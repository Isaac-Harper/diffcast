import { generateAuthenticationOptions } from '@simplewebauthn/server'
import { headers } from 'next/headers'
import { requestOrigin } from '@/lib/http'
import { clientIp } from '@/lib/login-throttle'
import { PASSKEY_CHALLENGE_TTL_MS, rpConfigFromOrigin } from '@/lib/passkeys'
import { addPasskeyChallenge } from '@/lib/store/passkeys'
import { consumeDurableLimit } from '@/lib/store/rate-limit'

export async function POST(): Promise<Response> {
	const ip = await clientIp()
	if (await consumeDurableLimit(`passkey-opt-ip:${ip}`, 30, 10 * 60_000)) {
		return Response.json({ error: 'Too many attempts. Try again shortly.' }, { status: 429 })
	}
	const rp = rpConfigFromOrigin(requestOrigin(await headers()))
	const options = await generateAuthenticationOptions({
		rpID: rp.rpID,
		userVerification: 'preferred',
	})
	await addPasskeyChallenge({
		challenge: options.challenge,
		kind: 'authenticate',
		listenerId: null,
		expiresAt: new Date(Date.now() + PASSKEY_CHALLENGE_TTL_MS),
	})
	return Response.json(options, { headers: { 'cache-control': 'no-store' } })
}
