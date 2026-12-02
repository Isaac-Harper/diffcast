import { verifyAuthenticationResponse } from '@simplewebauthn/server'
import type { AuthenticationResponseJSON } from '@simplewebauthn/server'
import { headers } from 'next/headers'
import { trackServerEvent } from '@/lib/analytics-server'
import { badJson, readJson, requestOrigin } from '@/lib/http'
import { returnPathAfterSignIn, startListenerSession } from '@/lib/listener-auth'
import { clientIp } from '@/lib/login-throttle'
import { decodePublicKey, rpConfigFromOrigin } from '@/lib/passkeys'
import {
	consumePasskeyChallenge,
	findServedPasskey,
	updatePasskeyUsage,
} from '@/lib/store/passkeys'
import { consumeDurableLimit } from '@/lib/store/rate-limit'

export async function POST(request: Request): Promise<Response> {
	const ip = await clientIp()
	if (await consumeDurableLimit(`passkey-verify-ip:${ip}`, 20, 10 * 60_000)) {
		return Response.json({ error: 'Too many attempts. Try again shortly.' }, { status: 429 })
	}
	const json = await readJson(request)
	if (!json.ok || !json.body || typeof json.body !== 'object') return badJson()
	const payload = json.body as { challenge?: unknown; response?: unknown; next?: unknown }
	if (
		typeof payload.challenge !== 'string' ||
		!payload.response ||
		typeof payload.response !== 'object'
	) {
		return Response.json({ error: 'Invalid passkey response.' }, { status: 400 })
	}
	const response = payload.response as AuthenticationResponseJSON
	if (typeof response.id !== 'string' || !response.id) {
		return Response.json({ error: 'Missing credential id.' }, { status: 400 })
	}
	const consumed = await consumePasskeyChallenge(payload.challenge, 'authenticate', null)
	if (!consumed) {
		return Response.json({ error: 'Sign in challenge expired. Try again.' }, { status: 400 })
	}
	const passkey = await findServedPasskey(response.id)
	if (!passkey) {
		return Response.json(
			{ error: 'Passkey not recognized for an active subscription.' },
			{ status: 401 }
		)
	}
	const rp = rpConfigFromOrigin(requestOrigin(await headers()))
	let verification
	try {
		verification = await verifyAuthenticationResponse({
			response,
			expectedChallenge: payload.challenge,
			expectedOrigin: rp.expectedOrigin,
			expectedRPID: rp.rpID,
			requireUserVerification: false,
			credential: {
				id: passkey.credentialId,
				publicKey: decodePublicKey(passkey.publicKey),
				counter: passkey.counter,
				transports: passkey.transports,
			},
		})
	} catch {
		return Response.json({ error: 'Passkey verification failed.' }, { status: 401 })
	}
	if (!verification.verified) {
		return Response.json({ error: 'Passkey verification failed.' }, { status: 401 })
	}
	await updatePasskeyUsage(passkey.id, verification.authenticationInfo.newCounter)
	await startListenerSession(passkey.listenerId)
	await trackServerEvent('signin_completed', { method: 'passkey' }, request.headers)
	const redirectTo = await returnPathAfterSignIn(payload.next)
	return Response.json({ ok: true, redirectTo }, { headers: { 'cache-control': 'no-store' } })
}
