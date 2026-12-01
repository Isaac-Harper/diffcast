import { beforeEach, describe, expect, it, vi } from 'vitest'
import { feedMisses } from '@/lib/feed-access'
import { hashFeedToken } from '@/lib/feed-tokens'
import { FakeMailer } from '@/lib/email/fake-mailer'
import { hashLoginToken } from '@/lib/listener-session'
import { SIGN_IN_SENT, signInByEmail, signInByIp } from '@/lib/signin'
import {
	emailMySignInLink,
	saveMyDays,
	saveMyInterests,
	sendMyFeedback,
	submitFeedback,
} from './actions'

describe('email me a sign in link', () => {
	beforeEach(() => {
		state.tokens = new Map([[hashFeedToken('1'.repeat(64)), { id: 11, listenerId: 1 }]])
		state.cookies = []
		state.loginTokens = new Map()
		state.mailer = new FakeMailer()
		state.ip = '192.0.2.60'
		feedMisses.clear()
		signInByIp.clear()
		signInByEmail.clear()
	})

	function tokenForm(token: string): FormData {
		const data = new FormData()
		data.set('token', token)
		return data
	}

	it('emails a one time link to the listener address and never sets a session', async () => {
		const result = await emailMySignInLink(IDLE, tokenForm('1'.repeat(64)))
		expect(result).toEqual({ status: 'saved', message: SIGN_IN_SENT })
		expect(state.mailer.sent.map((message) => message.to)).toEqual(['ana@example.com'])
		const link = /signin\/confirm\?token=([0-9a-f]{64})/.exec(state.mailer.sent[0]?.text ?? '')?.[1]
		expect(link).toBeTruthy()
		expect(state.loginTokens.get(hashLoginToken(link ?? ''))).toBe(1)
		expect(state.cookies).toEqual([])
	})

	it('sends nothing for a bad token and throttles repeats per address', async () => {
		expect((await emailMySignInLink(IDLE, tokenForm('9'.repeat(64)))).status).toBe('error')
		for (let index = 0; index < 5; index += 1) {
			state.ip = `192.0.2.${100 + index}`
			expect((await emailMySignInLink(IDLE, tokenForm('1'.repeat(64)))).status).toBe('saved')
		}
		expect(state.mailer.sent).toHaveLength(3)
		expect(state.cookies).toEqual([])
	})
})

const state = vi.hoisted(() => ({
	tokens: new Map<string, { id: number; listenerId: number }>(),
	feedback: [] as { episodeId: number; input: unknown }[],
	productFeedback: [] as unknown[],
	limited: new Set<string>(),
	interests: [] as { listenerId: number; rows: unknown }[],
	days: [] as { listenerId: number; days: number[] }[],
	ip: '192.0.2.50',
	cookies: [] as { name: string; value: string }[],
	loginTokens: new Map<string, number>(),
	mailer: null as unknown as import('@/lib/email/fake-mailer').FakeMailer,
}))

vi.mock('@/lib/db', () => ({
	sql: () => {
		throw new Error('The database must not be used in this test')
	},
}))
vi.mock('next/cache', () => ({ refresh: () => undefined }))
vi.mock('next/headers', () => ({
	headers: async () =>
		new Headers({ 'x-forwarded-for': state.ip, host: 'diffcast.fm', 'x-forwarded-proto': 'https' }),
	cookies: async () => ({
		get: () => undefined,
		set: (name: string, value: string) => {
			state.cookies.push({ name, value })
		},
		delete: () => undefined,
	}),
}))
vi.mock('@/lib/email/resend-mailer', () => ({ currentMailer: () => state.mailer }))
vi.mock('@/lib/store/login-tokens', () => ({
	addLoginToken: async (listenerId: number, hash: string) => {
		state.loginTokens.set(hash, listenerId)
	},
}))
vi.mock('@/lib/store/feed-tokens', () => ({
	findServedFeedToken: async (hash: string) => state.tokens.get(hash) ?? null,
}))
vi.mock('@/lib/store/episodes', () => ({
	listenerOwnsEpisode: async (listenerId: number, episodeId: number) =>
		(listenerId === 1 && episodeId === 101) || (listenerId === 2 && episodeId === 202),
}))
vi.mock('@/lib/store/interests', () => ({
	saveInterests: async (listenerId: number, rows: unknown) => {
		state.interests.push({ listenerId, rows })
	},
}))
vi.mock('@/lib/store/listeners', () => ({
	getListener: async (id: number) => (id === 1 ? { id: 1, email: 'ana@example.com' } : null),
	setListenerDays: async (listenerId: number, days: number[]) => {
		state.days.push({ listenerId, days })
	},
}))
vi.mock('@/lib/store/rate-limit', () => ({
	consumeDurableLimit: async (key: string) => state.limited.has(key),
}))
vi.mock('@/lib/store/product-feedback', () => ({
	addProductFeedback: async (input: unknown) => {
		state.productFeedback.push(input)
		return state.productFeedback.length
	},
}))
vi.mock('@/lib/store/feedback', () => ({
	addFeedback: async (episodeId: number, input: unknown) => {
		state.feedback.push({ episodeId, input })
	},
}))

const ONE = '1'.repeat(64)
const REVOKED = '9'.repeat(64)
const IDLE = { status: 'idle' as const, message: '' }

function form(values: Record<string, string>): FormData {
	const data = new FormData()
	for (const [key, value] of Object.entries(values)) data.set(key, value)
	return data
}

describe('listener page actions', () => {
	beforeEach(() => {
		state.tokens = new Map([[hashFeedToken(ONE), { id: 11, listenerId: 1 }]])
		state.feedback.length = 0
		state.productFeedback.length = 0
		state.limited = new Set()
		state.mailer = new FakeMailer()
		vi.stubEnv('RESEND_API_KEY', 're_test')
		state.interests.length = 0
		state.days.length = 0
		state.ip = '192.0.2.50'
		feedMisses.clear()
	})

	it('saves feedback on the listener own episode', async () => {
		const result = await submitFeedback(
			IDLE,
			form({ token: ONE, episodeId: '101', listened: 'yes', useful: 'up', note: 'Good' })
		)
		expect(result.status).toBe('saved')
		expect(state.feedback).toEqual([
			{ episodeId: 101, input: { listened: 'yes', useful: 'up', note: 'Good' } },
		])
		expect(state.mailer.sent.map((message) => message.subject)).toEqual([
			'Diffcast episode note from ana@example.com',
		])
		expect(state.mailer.sent[0]?.text).toContain('/admin/episodes/101')
	})

	it('emails the owner only for a note', async () => {
		await submitFeedback(IDLE, form({ token: ONE, episodeId: '101', listened: 'yes' }))
		expect(state.feedback).toHaveLength(1)
		expect(state.mailer.sent).toEqual([])
	})

	it('sends product feedback for the token listener, never storing the token', async () => {
		const result = await sendMyFeedback(
			IDLE,
			form({ token: ONE, kind: 'idea', message: 'More markets, please' })
		)
		expect(result).toEqual({ status: 'saved', message: 'Thanks, sent.' })
		expect(state.productFeedback).toEqual([
			{
				listenerId: 1,
				source: 'web',
				kind: 'idea',
				message: 'More markets, please',
				page: '/l/[token]',
			},
		])
		expect(JSON.stringify(state.productFeedback)).not.toContain(ONE)
		const sent = state.mailer.sent[0]
		expect(sent?.subject).toBe('Diffcast feedback (idea) from ana@example.com')
		expect(sent?.text).toContain('More markets, please')
		expect(sent?.text).toContain('Source: web')
	})

	it('keeps product feedback when the owner email fails', async () => {
		state.mailer.failNext = true
		const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
		const result = await sendMyFeedback(IDLE, form({ token: ONE, kind: 'bug', message: 'Broken' }))
		expect(result.status).toBe('saved')
		expect(state.productFeedback).toHaveLength(1)
		expect(errors).toHaveBeenCalledOnce()
		errors.mockRestore()
	})

	it('refuses product feedback that is throttled, invalid or from a bad token', async () => {
		expect(
			(await sendMyFeedback(IDLE, form({ token: REVOKED, kind: 'bug', message: 'x' }))).status
		).toBe('error')
		expect(
			(await sendMyFeedback(IDLE, form({ token: ONE, kind: 'rant', message: 'x' }))).status
		).toBe('error')
		state.limited.add(`feedback:ip:${state.ip}`)
		expect(await sendMyFeedback(IDLE, form({ token: ONE, kind: 'bug', message: 'x' }))).toEqual({
			status: 'error',
			message: 'Too many messages. Try again in an hour.',
		})
		state.limited = new Set(['feedback:listener:1'])
		expect(
			(await sendMyFeedback(IDLE, form({ token: ONE, kind: 'bug', message: 'x' }))).status
		).toBe('error')
		expect(state.productFeedback).toEqual([])
		expect(state.mailer.sent).toEqual([])
	})

	it("rejects feedback on another listener's episode", async () => {
		const result = await submitFeedback(
			IDLE,
			form({ token: ONE, episodeId: '202', listened: 'yes' })
		)
		expect(result).toEqual({ status: 'error', message: 'Unknown episode.' })
		expect(state.feedback).toEqual([])
	})

	it('rejects a revoked or malformed token and bad input', async () => {
		for (const token of [REVOKED, 'nope', '']) {
			const result = await submitFeedback(IDLE, form({ token, episodeId: '101', listened: 'yes' }))
			expect(result.status, token).toBe('error')
		}
		const bad = await submitFeedback(
			IDLE,
			form({ token: ONE, episodeId: '101', listened: 'kinda' })
		)
		expect(bad.status).toBe('error')
		expect(state.feedback).toEqual([])
	})

	it('applies the miss throttle: a blocked IP cannot use even a valid token', async () => {
		for (let index = 0; index < 10; index += 1) feedMisses.add(state.ip)
		const feedback = await submitFeedback(
			IDLE,
			form({ token: ONE, episodeId: '101', listened: 'yes' })
		)
		expect(feedback).toEqual({ status: 'error', message: 'Too many attempts. Try again later.' })
		expect(state.feedback).toEqual([])
		state.ip = '192.0.2.51'
		const allowed = await submitFeedback(
			IDLE,
			form({ token: ONE, episodeId: '101', listened: 'yes' })
		)
		expect(allowed.status).toBe('saved')
	})

	it('counts a bad token as a miss', async () => {
		await submitFeedback(IDLE, form({ token: REVOKED, episodeId: '101', listened: 'yes' }))
		expect(feedMisses.blocked(state.ip)).toBe(false)
		for (let index = 0; index < 9; index += 1) feedMisses.add(state.ip)
		expect(feedMisses.blocked(state.ip)).toBe(true)
	})

	function interestsForm(token: string, topics: string[]): FormData {
		const data = form({ token, listenerId: '2', id: '2' })
		for (const topic of topics) {
			data.append('topic[]', topic)
			data.append('take[]', topic === 'Security' ? 'Passkeys are ready' : '')
			data.append('note[]', '')
			data.append('active[]', topic === 'Hardware' ? 'false' : 'true')
		}
		return data
	}

	it('saves interests only for the listener the token belongs to', async () => {
		const result = await saveMyInterests(IDLE, interestsForm(ONE, ['Security', 'Hardware']))
		expect(result.status).toBe('saved')
		expect(state.interests).toEqual([
			{
				listenerId: 1,
				rows: [
					{ topic: 'Security', take: 'Passkeys are ready', note: null, active: true },
					{ topic: 'Hardware', take: null, note: null, active: false },
				],
			},
		])
	})

	it('saves no interests for a bad token, a blocked IP or an empty list', async () => {
		for (const token of [REVOKED, 'nope', '']) {
			const result = await saveMyInterests(IDLE, interestsForm(token, ['Security']))
			expect(result.status, token).toBe('error')
		}
		expect(await saveMyInterests(IDLE, interestsForm(ONE, []))).toEqual({
			status: 'error',
			message: 'Keep at least one interest.',
		})
		feedMisses.clear()
		for (let index = 0; index < 10; index += 1) feedMisses.add(state.ip)
		expect(await saveMyInterests(IDLE, interestsForm(ONE, ['Security']))).toEqual({
			status: 'error',
			message: 'Too many attempts. Try again later.',
		})
		expect(state.interests).toEqual([])
	})

	function daysForm(token: string, days: string[]): FormData {
		const data = form({ token, listenerId: '2', id: '2' })
		for (const day of days) data.append('days', day)
		return data
	}

	it('saves days only for the listener the token belongs to', async () => {
		const result = await saveMyDays(IDLE, daysForm(ONE, ['5', '1', '3', '3']))
		expect(result).toEqual({ status: 'saved', message: 'Days saved.' })
		expect(state.days).toEqual([{ listenerId: 1, days: [1, 3, 5] }])
	})

	it('saves no days for a bad token, a blocked IP, no day or a bad day', async () => {
		for (const token of [REVOKED, 'nope', '']) {
			const result = await saveMyDays(IDLE, daysForm(token, ['1']))
			expect(result.status, token).toBe('error')
		}
		expect(await saveMyDays(IDLE, daysForm(ONE, []))).toEqual({
			status: 'error',
			message: 'Pick at least one day.',
		})
		expect((await saveMyDays(IDLE, daysForm(ONE, ['1', '8']))).status).toBe('error')
		feedMisses.clear()
		for (let index = 0; index < 10; index += 1) feedMisses.add(state.ip)
		expect(await saveMyDays(IDLE, daysForm(ONE, ['1']))).toEqual({
			status: 'error',
			message: 'Too many attempts. Try again later.',
		})
		expect(state.days).toEqual([])
	})
})
