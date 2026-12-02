import { verifyRegistrationResponse } from '@simplewebauthn/server'
import type { RegistrationResponseJSON } from '@simplewebauthn/server'
import { headers } from 'next/headers'
import { trackServerEvent } from '@/lib/analytics-server'
import { badJson, readJson, requestOrigin } from '@/lib/http'
import { sessionListenerId } from '@/lib/listener-auth'
import {
	cleanTransports,
	encodePublicKey,
	parsePasskeyLabel,
	rpConfigFromOrigin,
} from '@/lib/passkeys'
import { addPasskey, consumePasskeyChallenge } from '@/lib/store/passkeys'

export async function POST(request: Request): Promise<Response> {
	const listenerId = await sessionListenerId()
	if (listenerId === null) {
		return Response.json({ error: 'Sign in first.' }, { status: 401 })
	}
	const json = await readJson(request)
	if (!json.ok || !json.body || typeof json.body !== 'object') return badJson()
	const payload = json.body as {
		challenge?: unknown
		response?: unknown
		label?: unknown
	}
	if (
		typeof payload.challenge !== 'string' ||
		!payload.response ||
		typeof payload.response !== 'object'
	) {
		return Response.json({ error: 'Invalid passkey payload.' }, { status: 400 })
	}
	const consumed = await consumePasskeyChallenge(payload.challenge, 'register', listenerId)
	if (!consumed) {
		return Response.json({ error: 'Passkey challenge expired. Try again.' }, { status: 400 })
	}
	const headerList = await headers()
	const rp = rpConfigFromOrigin(requestOrigin(headerList))
	let verification
	try {
		verification = await verifyRegistrationResponse({
			response: payload.response as RegistrationResponseJSON,
			expectedChallenge: payload.challenge,
			expectedOrigin: rp.expectedOrigin,
			expectedRPID: rp.rpID,
			requireUserVerification: false,
		})
	} catch {
		return Response.json({ error: 'Could not verify passkey.' }, { status: 400 })
	}
	if (!verification.verified || !verification.registrationInfo) {
		return Response.json({ error: 'Passkey verification failed.' }, { status: 400 })
	}
	const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo
	const label = parsePasskeyLabel(payload.label, headerList.get('user-agent'))
	const id = await addPasskey({
		listenerId,
		credentialId: credential.id,
		publicKey: encodePublicKey(credential.publicKey),
		counter: credential.counter,
		transports: cleanTransports(credential.transports),
		deviceType: credentialDeviceType,
		backedUp: credentialBackedUp,
		label,
	})
	await trackServerEvent('passkey_added', { device: label }, request.headers)
	return Response.json({ ok: true, id, label }, { headers: { 'cache-control': 'no-store' } })
}
