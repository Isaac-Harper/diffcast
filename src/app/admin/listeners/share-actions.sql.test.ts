import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SESSION_COOKIE, signingKey, signSession } from '@/lib/session'
import { shareEpisode } from './actions'

const SECRET = 's'.repeat(40)
const PASSWORD = 'owner-password'

const state = vi.hoisted(() => ({ session: undefined as string | undefined }))

vi.mock('@/lib/db', async () => {
	const { createTestDatabase } = await import('@/test/pglite')
	return createTestDatabase()
})
vi.mock('next/cache', () => ({ refresh: () => undefined }))
vi.mock('next/headers', () => ({
	cookies: async () => ({
		get: (name: string) =>
			name === SESSION_COOKIE && state.session ? { name, value: state.session } : undefined,
	}),
}))

const db = (await import('@/lib/db')) as unknown as {
	query: (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>
}

async function episodeOf(listener: {
	email: string
	comped: boolean
	customer: string | null
	subscription: string | null
	status: string | null
}): Promise<number> {
	const [row] = await db.query(
		`INSERT INTO listeners (name, email, timezone, comped, stripe_customer_id, stripe_subscription_id,
			subscription_status)
		VALUES ('L', $1, 'UTC', $2, $3, $4, $5) RETURNING id`,
		[listener.email, listener.comped, listener.customer, listener.subscription, listener.status]
	)
	const [episode] = await db.query(
		`INSERT INTO episodes (listener_id, published_on, title, summary, story_count, segments, turns,
			metrics, audio_url, audio_bytes, duration_seconds)
		VALUES ($1, '2026-11-30', 'T', 'S', 1, '[]'::jsonb, '[]'::jsonb, '{}'::jsonb, 'a.mp3', 1, 60)
		RETURNING id`,
		[row?.['id']]
	)
	return episode?.['id'] as number
}

function form(episodeId: number): FormData {
	const data = new FormData()
	data.set('episodeId', String(episodeId))
	return data
}

async function shareCount(episodeId: number): Promise<number> {
	const rows = await db.query(`SELECT id FROM episode_shares WHERE episode_id = $1`, [episodeId])
	return rows.length
}

beforeEach(() => {
	vi.stubEnv('DIFFCAST_ADMIN_PASSWORD', PASSWORD)
	vi.stubEnv('DIFFCAST_SESSION_SECRET', SECRET)
	state.session = signSession(signingKey(SECRET, PASSWORD))
})

describe('shareEpisode on the real schema', () => {
	it("shares a comped sample listener's episode once", async () => {
		const episodeId = await episodeOf({
			email: 'sample@example.com',
			comped: true,
			customer: null,
			subscription: null,
			status: null,
		})
		await shareEpisode(form(episodeId))
		await shareEpisode(form(episodeId))
		expect(await shareCount(episodeId)).toBe(1)
	})

	it("refuses a paying or formerly paying listener's episode in the action itself", async () => {
		for (const listener of [
			{
				email: 'pay@example.com',
				comped: false,
				customer: 'cus_a',
				subscription: 'sub_a',
				status: 'active',
			},
			{
				email: 'gone@example.com',
				comped: false,
				customer: 'cus_b',
				subscription: 'sub_b',
				status: 'canceled',
			},
			{
				email: 'comped@example.com',
				comped: true,
				customer: 'cus_c',
				subscription: 'sub_c',
				status: 'canceled',
			},
		]) {
			const episodeId = await episodeOf(listener)
			await expect(shareEpisode(form(episodeId)), listener.email).rejects.toThrow(
				`Episode ${episodeId} belongs to a listener who is not comped or has had a Stripe subscription`
			)
			expect(await shareCount(episodeId)).toBe(0)
		}
	})

	it('refuses an unknown episode and writes nothing without a session', async () => {
		await expect(shareEpisode(form(999_999))).rejects.toThrow('Unknown episode 999999')
		const episodeId = await episodeOf({
			email: 'nosession@example.com',
			comped: true,
			customer: null,
			subscription: null,
			status: null,
		})
		state.session = undefined
		await expect(shareEpisode(form(episodeId))).rejects.toMatchObject({
			digest: expect.stringMatching(/^NEXT_REDIRECT;.*\/login/),
		})
		expect(await shareCount(episodeId)).toBe(0)
	})
})
