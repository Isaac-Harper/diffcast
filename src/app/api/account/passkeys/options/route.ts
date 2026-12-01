import { generateRegistrationOptions } from '@simplewebauthn/server'
import { headers } from 'next/headers'
import { requestOrigin } from '@/lib/http'
import { sessionListenerId } from '@/lib/listener-auth'
import {
	MAX_PASSKEYS_PER_LISTENER,
	PASSKEY_CHALLENGE_TTL_MS,
	rpConfigFromOrigin,
} from '@/lib/passkeys'
import { getListener } from '@/lib/store/listeners'
import { addPasskeyChallenge, listListenerPasskeyCredentials } from '@/lib/store/passkeys'

export async function POST(): Promise<Response> {
	const listenerId = await sessionListenerId()
	if (listenerId === null) {
		return Response.json({ error: 'Sign in first.' }, { status: 401 })
	}
	const [listener, existing] = await Promise.all([
		getListener(listenerId),
		listListenerPasskeyCredentials(listenerId),
	])
	if (!listener || !listener.email) {
		return Response.json({ error: 'Listener account not found.' }, { status: 404 })
	}
	if (existing.length >= MAX_PASSKEYS_PER_LISTENER) {
		return Response.json(
			{ error: `Remove an existing passkey first (limit ${MAX_PASSKEYS_PER_LISTENER}).` },
			{ status: 400 }
		)
	}
	const rp = rpConfigFromOrigin(requestOrigin(await headers()))
	const options = await generateRegistrationOptions({
		rpName: rp.rpName,
		rpID: rp.rpID,
		userName: listener.email,
		userDisplayName: listener.name,
		userID: new TextEncoder().encode(`listener:${listener.id}`),
		attestationType: 'none',
		excludeCredentials: existing.map((cred) => ({
			id: cred.credentialId,
			transports: cred.transports,
		})),
		authenticatorSelection: {
			residentKey: 'required',
			userVerification: 'preferred',
		},
	})
	await addPasskeyChallenge({
		challenge: options.challenge,
		kind: 'register',
		listenerId: listener.id,
		expiresAt: new Date(Date.now() + PASSKEY_CHALLENGE_TTL_MS),
	})
	return Response.json(options, { headers: { 'cache-control': 'no-store' } })
}
