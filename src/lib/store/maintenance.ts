import { sql } from '../db'

export interface PurgeCounts {
	workContext: number
	oauthTokens: number
	oauthCodes: number
	loginTokens: number
	oauthClients: number
	rateLimits: number
	passkeyChallenges: number
}

function isMissingTable(error: unknown): boolean {
	if (!error || typeof error !== 'object') return false
	const code = 'code' in error ? (error as { code?: unknown }).code : undefined
	if (code === '42P01') return true
	const message = error instanceof Error ? error.message : String(error)
	return message.includes('does not exist')
}

export async function purgeExpiredRecords(): Promise<PurgeCounts> {
	const [workContext, oauthTokens, oauthCodes, loginTokens, oauthClients] = await Promise.all([
		sql`DELETE FROM work_context WHERE expires_at <= now() RETURNING id` as Promise<unknown[]>,
		sql`
			DELETE FROM oauth_tokens
			WHERE (revoked_at IS NOT NULL AND revoked_at < now() - interval '1 day')
				OR expires_at < now() - interval '1 day'
			RETURNING id
		` as Promise<unknown[]>,
		sql`
			DELETE FROM oauth_codes
			WHERE (used_at IS NOT NULL AND used_at < now() - interval '1 day')
				OR expires_at < now() - interval '1 day'
			RETURNING id
		` as Promise<unknown[]>,
		sql`
			DELETE FROM login_tokens
			WHERE (used_at IS NOT NULL AND used_at < now() - interval '1 day')
				OR expires_at < now() - interval '1 day'
			RETURNING id
		` as Promise<unknown[]>,
		sql`
			DELETE FROM oauth_clients c
			WHERE c.kind = 'registered'
				AND c.created_at < now() - interval '30 days'
				AND NOT EXISTS (SELECT 1 FROM oauth_grants g WHERE g.client_id = c.id)
				AND NOT EXISTS (SELECT 1 FROM oauth_codes k WHERE k.client_id = c.id)
			RETURNING c.id
		` as Promise<unknown[]>,
	])
	let rateLimits = 0
	try {
		const deleted = (await sql`
			DELETE FROM rate_limits WHERE reset_at <= now() RETURNING key
		`) as unknown[]
		rateLimits = deleted.length
	} catch (error) {
		if (!isMissingTable(error)) throw error
	}
	let passkeyChallenges = 0
	try {
		const deleted = (await sql`
			DELETE FROM passkey_challenges
			WHERE expires_at <= now() OR (used_at IS NOT NULL AND used_at < now() - interval '1 hour')
			RETURNING id
		`) as unknown[]
		passkeyChallenges = deleted.length
	} catch (error) {
		if (!isMissingTable(error)) throw error
	}
	return {
		workContext: workContext.length,
		oauthTokens: oauthTokens.length,
		oauthCodes: oauthCodes.length,
		loginTokens: loginTokens.length,
		oauthClients: oauthClients.length,
		rateLimits,
		passkeyChallenges,
	}
}
