import { sql } from '../db'

function isMissingTable(error: unknown): boolean {
	if (!error || typeof error !== 'object') return false
	const code = 'code' in error ? (error as { code?: unknown }).code : undefined
	if (code === '42P01') return true
	const message = error instanceof Error ? error.message : String(error)
	return message.includes('relation "rate_limits" does not exist')
}

export async function consumeDurableLimit(
	key: string,
	max: number,
	windowMs: number
): Promise<boolean> {
	const windowSeconds = Math.max(1, Math.ceil(windowMs / 1000))
	try {
		const rows = (await sql`
			INSERT INTO rate_limits (key, count, reset_at)
			VALUES (${key}, 1, now() + make_interval(secs => ${windowSeconds}))
			ON CONFLICT (key) DO UPDATE SET
				count = CASE
					WHEN rate_limits.reset_at <= now() THEN 1
					ELSE rate_limits.count + 1
				END,
				reset_at = CASE
					WHEN rate_limits.reset_at <= now() THEN now() + make_interval(secs => ${windowSeconds})
					ELSE rate_limits.reset_at
				END
			RETURNING count
		`) as { count: number }[]
		return (rows[0]?.count ?? 0) > max
	} catch (error) {
		if (isMissingTable(error)) return false
		throw error
	}
}
