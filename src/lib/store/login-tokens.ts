import { sql } from '../db'
import { LOGIN_CODE_TTL_MS, MAX_LOGIN_CODE_ATTEMPTS } from '../listener-session'

export async function addLoginToken(
	listenerId: number,
	tokenHash: string,
	expiresAt: Date,
	codeHash?: string
): Promise<void> {
	await sql`
		INSERT INTO login_tokens (listener_id, token_hash, code_hash, expires_at)
		VALUES (${listenerId}, ${tokenHash}, ${codeHash ?? null}, ${expiresAt.toISOString()}::timestamptz)
	`
}

export async function consumeLoginToken(tokenHash: string): Promise<number | null> {
	const rows = (await sql`
		UPDATE login_tokens SET used_at = now()
		WHERE token_hash = ${tokenHash} AND used_at IS NULL AND expires_at > now()
		RETURNING listener_id
	`) as { listener_id: number }[]
	return rows[0]?.listener_id ?? null
}

export async function consumeLoginCode(listenerId: number, codeHash: string): Promise<boolean> {
	const cutoff = new Date(Date.now() - LOGIN_CODE_TTL_MS).toISOString()
	const matched = (await sql`
		WITH latest AS (
			SELECT id, code_hash, code_attempts
			FROM login_tokens
			WHERE listener_id = ${listenerId}
				AND used_at IS NULL
				AND code_hash IS NOT NULL
				AND expires_at > now()
				AND created_at > ${cutoff}::timestamptz
			ORDER BY created_at DESC, id DESC
			LIMIT 1
		)
		UPDATE login_tokens t
		SET used_at = CASE WHEN latest.code_hash = ${codeHash} AND latest.code_attempts < ${MAX_LOGIN_CODE_ATTEMPTS} THEN now() ELSE t.used_at END,
			code_attempts = CASE WHEN latest.code_hash = ${codeHash} THEN t.code_attempts ELSE least(t.code_attempts + 1, ${MAX_LOGIN_CODE_ATTEMPTS}) END
		FROM latest
		WHERE t.id = latest.id
		RETURNING (t.used_at IS NOT NULL AND latest.code_hash = ${codeHash}) AS ok
	`) as { ok: boolean }[]
	return Boolean(matched[0]?.ok)
}
