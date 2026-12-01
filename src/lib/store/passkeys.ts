import type { AuthenticatorTransport, CredentialDeviceType } from '@simplewebauthn/server'
import { sql } from '../db'
import { cleanTransports } from '../passkeys'
import { servedListener } from './served'

export interface PasskeyRow {
	id: number
	listenerId: number
	credentialId: string
	publicKey: string
	counter: number
	transports: AuthenticatorTransport[]
	deviceType: CredentialDeviceType
	backedUp: boolean
	label: string
	createdAt: string
	lastUsedAt: string | null
}

export interface PasskeySummary {
	id: number
	label: string
	createdAt: string
	lastUsedAt: string | null
}

function isMissingTable(error: unknown): boolean {
	if (!error || typeof error !== 'object') return false
	const code = 'code' in error ? (error as { code?: unknown }).code : undefined
	if (code === '42P01') return true
	const message = error instanceof Error ? error.message : String(error)
	return message.includes('does not exist')
}

export async function listPasskeys(listenerId: number): Promise<PasskeySummary[]> {
	try {
		return (await sql`
			SELECT id, label, created_at::text AS "createdAt", last_used_at::text AS "lastUsedAt"
			FROM passkeys
			WHERE listener_id = ${listenerId}
			ORDER BY created_at DESC, id DESC
		`) as PasskeySummary[]
	} catch (error) {
		if (isMissingTable(error)) return []
		throw error
	}
}

export async function listListenerPasskeyCredentials(
	listenerId: number
): Promise<{ credentialId: string; transports: AuthenticatorTransport[] }[]> {
	const rows = (await sql`
		SELECT credential_id AS "credentialId", transports
		FROM passkeys WHERE listener_id = ${listenerId}
	`) as { credentialId: string; transports: string[] }[]
	return rows.map((row) => ({
		credentialId: row.credentialId,
		transports: cleanTransports(row.transports),
	}))
}

export async function findServedPasskey(credentialId: string): Promise<PasskeyRow | null> {
	const rows = (await sql`
		SELECT p.id, p.listener_id AS "listenerId", p.credential_id AS "credentialId",
			p.public_key AS "publicKey", p.counter::float8 AS counter, p.transports,
			p.device_type AS "deviceType", p.backed_up AS "backedUp", p.label,
			p.created_at::text AS "createdAt", p.last_used_at::text AS "lastUsedAt"
		FROM passkeys p
		JOIN listeners l ON l.id = p.listener_id
		WHERE p.credential_id = ${credentialId} AND ${servedListener()}
	`) as (Omit<PasskeyRow, 'transports'> & { transports: string[] })[]
	const row = rows[0]
	if (!row) return null
	return { ...row, transports: cleanTransports(row.transports) }
}

export async function addPasskey(input: {
	listenerId: number
	credentialId: string
	publicKey: string
	counter: number
	transports: readonly string[]
	deviceType: CredentialDeviceType
	backedUp: boolean
	label: string
}): Promise<number> {
	const rows = (await sql`
		INSERT INTO passkeys (listener_id, credential_id, public_key, counter, transports, device_type,
			backed_up, label)
		VALUES (${input.listenerId}, ${input.credentialId}, ${input.publicKey}, ${input.counter},
			${[...input.transports]}::text[], ${input.deviceType}, ${input.backedUp}, ${input.label})
		RETURNING id
	`) as { id: number }[]
	const row = rows[0]
	if (!row) throw new Error('Passkey insert returned no row')
	return row.id
}

export async function updatePasskeyUsage(id: number, counter: number): Promise<void> {
	await sql`
		UPDATE passkeys SET counter = ${counter}, last_used_at = now() WHERE id = ${id}
	`
}

export async function deletePasskey(listenerId: number, passkeyId: number): Promise<boolean> {
	const rows = (await sql`
		DELETE FROM passkeys WHERE id = ${passkeyId} AND listener_id = ${listenerId} RETURNING id
	`) as { id: number }[]
	return rows.length > 0
}

export async function addPasskeyChallenge(input: {
	challenge: string
	kind: 'register' | 'authenticate'
	listenerId: number | null
	expiresAt: Date
}): Promise<void> {
	await sql`
		INSERT INTO passkey_challenges (challenge, kind, listener_id, expires_at)
		VALUES (${input.challenge}, ${input.kind}, ${input.listenerId}, ${input.expiresAt.toISOString()}::timestamptz)
	`
}

export async function consumePasskeyChallenge(
	challenge: string,
	kind: 'register' | 'authenticate',
	listenerId: number | null
): Promise<boolean> {
	const rows = (await sql`
		UPDATE passkey_challenges SET used_at = now()
		WHERE challenge = ${challenge}
			AND kind = ${kind}
			AND used_at IS NULL
			AND expires_at > now()
			AND (${listenerId}::int IS NULL OR listener_id = ${listenerId})
		RETURNING id
	`) as { id: number }[]
	return rows.length > 0
}
