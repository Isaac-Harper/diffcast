import { describe, expect, it, vi } from 'vitest'
import {
	hashLoginCode,
	hashLoginToken,
	MAX_LOGIN_CODE_ATTEMPTS,
	newLoginCode,
	newLoginToken,
	normalizeLoginCode,
} from '../listener-session'
import {
	decodePublicKey,
	encodePublicKey,
	parsePasskeyLabel,
	rpConfigFromOrigin,
} from '../passkeys'
import { addLoginToken, consumeLoginCode, consumeLoginToken } from './login-tokens'
import {
	addPasskey,
	addPasskeyChallenge,
	consumePasskeyChallenge,
	deletePasskey,
	findServedPasskey,
	listPasskeys,
	updatePasskeyUsage,
} from './passkeys'

vi.mock('../db', async () => {
	const { createTestDatabase } = await import('@/test/pglite')
	return createTestDatabase()
})

const db = (await import('../db')) as unknown as {
	query: (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>
}

describe('email OTP codes and passkeys', () => {
	it('normalizes and hashes 6-digit login codes', () => {
		const code = newLoginCode()
		expect(code).toMatch(/^\d{6}$/)
		expect(normalizeLoginCode(` ${code.slice(0, 3)}-${code.slice(3)} `)).toBe(code)
		expect(normalizeLoginCode('12345')).toBeNull()
		expect(normalizeLoginCode('12345a')).toBeNull()
		expect(hashLoginCode(1, code)).toMatch(/^[0-9a-f]{64}$/)
		expect(hashLoginCode(1, code)).not.toBe(hashLoginCode(2, code))
	})

	it('consumes a valid 6-digit code once and locks out after max wrong attempts', async () => {
		const [listener] = await db.query(
			`INSERT INTO listeners (name, email, timezone, comped) VALUES ('OTP', 'otp@example.com', 'UTC', true) RETURNING id`
		)
		const listenerId = listener!['id'] as number
		const expiresAt = new Date(Date.now() + 30 * 60_000)

		const token = newLoginToken()
		const code = '482910'
		await addLoginToken(
			listenerId,
			hashLoginToken(token),
			expiresAt,
			hashLoginCode(listenerId, code)
		)

		expect(await consumeLoginCode(listenerId, hashLoginCode(listenerId, '111111'))).toBe(false)
		expect(await consumeLoginCode(listenerId, hashLoginCode(listenerId, code))).toBe(true)
		expect(await consumeLoginCode(listenerId, hashLoginCode(listenerId, code))).toBe(false)
		expect(await consumeLoginToken(hashLoginToken(token))).toBeNull()

		const lockedToken = newLoginToken()
		const lockedCode = '903125'
		await addLoginToken(
			listenerId,
			hashLoginToken(lockedToken),
			expiresAt,
			hashLoginCode(listenerId, lockedCode)
		)
		for (let attempt = 0; attempt < MAX_LOGIN_CODE_ATTEMPTS; attempt += 1) {
			expect(await consumeLoginCode(listenerId, hashLoginCode(listenerId, '000000'))).toBe(false)
		}
		expect(await consumeLoginCode(listenerId, hashLoginCode(listenerId, lockedCode))).toBe(false)
	})

	it('stores, resolves, updates, and deletes passkeys and single-use challenges', async () => {
		const [listener] = await db.query(
			`INSERT INTO listeners (name, email, timezone, comped) VALUES ('Key', 'key@example.com', 'UTC', true) RETURNING id`
		)
		const listenerId = listener!['id'] as number

		expect(rpConfigFromOrigin('https://diffcast.fm')).toEqual({
			rpID: 'diffcast.fm',
			expectedOrigin: 'https://diffcast.fm',
			rpName: 'Diffcast',
		})
		expect(parsePasskeyLabel('  MacBook Air  ', null)).toBe('MacBook Air')
		expect(parsePasskeyLabel('', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)')).toBe('iPhone')
		expect(parsePasskeyLabel('', null)).toBe('Passkey')

		const publicKey = new Uint8Array([1, 2, 3, 4, 250, 255])
		const encoded = encodePublicKey(publicKey)
		expect(Array.from(decodePublicKey(encoded))).toEqual(Array.from(publicKey))

		const passkeyId = await addPasskey({
			listenerId,
			credentialId: 'cred_test_1',
			publicKey: encoded,
			counter: 0,
			transports: ['internal'],
			deviceType: 'multiDevice',
			backedUp: true,
			label: 'Mac',
		})
		expect(passkeyId).toBeGreaterThan(0)

		const listed = await listPasskeys(listenerId)
		expect(listed).toHaveLength(1)
		expect(listed[0]?.label).toBe('Mac')

		const found = await findServedPasskey('cred_test_1')
		expect(found).toMatchObject({ listenerId, credentialId: 'cred_test_1', counter: 0 })

		await updatePasskeyUsage(passkeyId, 3)
		expect((await findServedPasskey('cred_test_1'))?.counter).toBe(3)

		const expiresAt = new Date(Date.now() + 5 * 60_000)
		await addPasskeyChallenge({
			challenge: 'chal_1',
			kind: 'authenticate',
			listenerId: null,
			expiresAt,
		})
		expect(await consumePasskeyChallenge('chal_1', 'authenticate', null)).toBe(true)
		expect(await consumePasskeyChallenge('chal_1', 'authenticate', null)).toBe(false)

		await addPasskeyChallenge({
			challenge: 'chal_reg',
			kind: 'register',
			listenerId,
			expiresAt,
		})
		expect(await consumePasskeyChallenge('chal_reg', 'register', listenerId + 1)).toBe(false)
		expect(await consumePasskeyChallenge('chal_reg', 'register', listenerId)).toBe(true)

		expect(await deletePasskey(listenerId + 1, passkeyId)).toBe(false)
		expect(await deletePasskey(listenerId, passkeyId)).toBe(true)
		expect(await listPasskeys(listenerId)).toEqual([])
	})
})
