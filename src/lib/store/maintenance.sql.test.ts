import { describe, expect, it, vi } from 'vitest'
import { upsertPaidListener } from './billing'
import { recentEpisodesForListeners, recentFeedbackNotesForListeners } from './episodes'
import { purgeExpiredRecords } from './maintenance'
import { consumeDurableLimit } from './rate-limit'

vi.mock('../db', async () => {
	const { createTestDatabase } = await import('@/test/pglite')
	return createTestDatabase()
})

const db = (await import('../db')) as unknown as {
	query: (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>
}

describe('maintenance, durable rate limits, and batched queries', () => {
	it('enforces durable rate limits and resets expired windows', async () => {
		expect(await consumeDurableLimit('test:ip', 2, 60_000)).toBe(false)
		expect(await consumeDurableLimit('test:ip', 2, 60_000)).toBe(false)
		expect(await consumeDurableLimit('test:ip', 2, 60_000)).toBe(true)
		await db.query(
			`UPDATE rate_limits SET reset_at = now() - interval '1 minute' WHERE key = 'test:ip'`
		)
		expect(await consumeDurableLimit('test:ip', 2, 60_000)).toBe(false)
	})

	it('purges expired work context, tokens, codes, and rate limits', async () => {
		const [listener] = await db.query(
			`INSERT INTO listeners (name, email, timezone, comped) VALUES ('Purge', 'p@example.com', 'UTC', true) RETURNING id`
		)
		const listenerId = listener!['id'] as number
		await db.query(
			`INSERT INTO work_context (listener_id, project, expires_at)
			VALUES ($1, 'old/proj', now() - interval '1 day'), ($1, 'live/proj', now() + interval '10 days')`,
			[listenerId]
		)
		await db.query(
			`INSERT INTO login_tokens (listener_id, token_hash, expires_at)
			VALUES ($1, 'dead-login', now() - interval '2 days'), ($1, 'live-login', now() + interval '1 hour')`,
			[listenerId]
		)
		await db.query(
			`INSERT INTO rate_limits (key, count, reset_at)
			VALUES ('expired:key', 5, now() - interval '1 minute')`
		)

		const purged = await purgeExpiredRecords()
		expect(purged.workContext).toBe(1)
		expect(purged.loginTokens).toBe(1)
		expect(purged.rateLimits).toBeGreaterThanOrEqual(1)

		const remaining = await db.query(`SELECT project FROM work_context WHERE listener_id = $1`, [
			listenerId,
		])
		expect(remaining).toEqual([{ project: 'live/proj' }])
	})

	it('batches recent episodes and feedback notes across listeners', async () => {
		const rows = await db.query(
			`INSERT INTO listeners (name, email, timezone, comped)
			VALUES ('One', 'one@example.com', 'UTC', true), ('Two', 'two@example.com', 'UTC', true)
			RETURNING id`
		)
		const [one, two] = rows.map((row) => row['id'] as number) as [number, number]
		const [ep] = await db.query(
			`INSERT INTO episodes (listener_id, published_on, title, summary, story_count, segments, turns, metrics, audio_url, audio_bytes, duration_seconds)
			VALUES ($1, '2026-11-20', 'Ep 1', 'S', 1, '[{"heading":"H1","kind":"news","challenges":null,"topics":[],"packages":["next"],"sources":[{"title":"T","url":"https://example.com"}]}]'::jsonb, '[]'::jsonb, '{}'::jsonb, 'https://a.private.blob.vercel-storage.com/episodes/1/a.mp3', 100, 60)
			RETURNING id`,
			[one]
		)
		await db.query(
			`INSERT INTO feedback (episode_id, listened, note) VALUES ($1, 'yes', 'Great episode')`,
			[ep!['id']]
		)

		const recent = await recentEpisodesForListeners([one, two], 5)
		expect(recent.get(one)).toHaveLength(1)
		expect(recent.get(one)?.[0]?.title).toBe('Ep 1')
		expect(recent.get(two)).toEqual([])

		const feedback = await recentFeedbackNotesForListeners([one, two], 5)
		expect(feedback.get(one)).toEqual([{ date: '2026-11-20', note: 'Great episode' }])
		expect(feedback.get(two)).toEqual([])
	})

	it('applies updated preferences when a returning customer resubscribes', async () => {
		const [s1] = await db.query(
			`INSERT INTO signups (email, timezone, interests_text, stack_text, days)
			VALUES ('ret@example.com', 'UTC', 'Rust', '', '{1,2,3,4,5}') RETURNING id`
		)
		const first = await upsertPaidListener({
			signupId: s1!['id'] as number,
			name: 'Ret',
			email: 'ret@example.com',
			timezone: 'UTC',
			interests: ['Rust'],
			replaceInterests: true,
			stack: [],
			days: [1, 2, 3, 4, 5],
			signupRef: null,
			customerId: 'cus_returning_1',
			subscription: {
				subscriptionId: 'sub_ret_1',
				status: 'active',
				periodEnd: null,
				cancelAt: null,
				cancelRequestedAt: null,
			},
		})
		await db.query(`UPDATE listeners SET active = false WHERE id = $1`, [first.id])

		const [s2] = await db.query(
			`INSERT INTO signups (email, timezone, interests_text, stack_text, days)
			VALUES ('ret@example.com', 'America/New_York', 'Postgres, Go', '', '{1,3,5}') RETURNING id`
		)
		const second = await upsertPaidListener({
			signupId: s2!['id'] as number,
			name: 'Ret',
			email: 'ret@example.com',
			timezone: 'America/New_York',
			interests: ['Postgres', 'Go'],
			replaceInterests: true,
			stack: [{ name: 'pg', ecosystem: 'npm' }],
			days: [1, 3, 5],
			signupRef: null,
			customerId: 'cus_returning_1',
			subscription: {
				subscriptionId: 'sub_ret_2',
				status: 'active',
				periodEnd: null,
				cancelAt: null,
				cancelRequestedAt: null,
			},
		})
		expect(second).toEqual({ id: first.id, timezone: 'America/New_York', days: [1, 3, 5] })
		const [row] = await db.query(`SELECT active, timezone, days FROM listeners WHERE id = $1`, [
			first.id,
		])
		expect(row).toEqual({ active: true, timezone: 'America/New_York', days: [1, 3, 5] })
		const topics = await db.query(
			`SELECT topic FROM interests WHERE listener_id = $1 ORDER BY sort`,
			[first.id]
		)
		expect(topics).toEqual([{ topic: 'Postgres' }, { topic: 'Go' }])
	})
})
