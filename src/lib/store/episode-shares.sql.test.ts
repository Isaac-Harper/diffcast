import { describe, expect, it, vi } from 'vitest'
import { newShareId } from '../episode-share'
import {
	createEpisodeShare,
	findSharedEpisode,
	listListenerEpisodeShares,
	revokeEpisodeShare,
	sharedEpisodeAudio,
} from './episode-shares'

vi.mock('../db', async () => {
	const { createTestDatabase } = await import('@/test/pglite')
	return createTestDatabase()
})

const db = (await import('../db')) as unknown as {
	query: (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>
}

const AUDIO = 'https://abc123.private.blob.vercel-storage.com/episodes/1/2026-11-30-x1.mp3'

const SEGMENTS = [
	{
		heading: 'Warriors win on the road',
		kind: 'challenge',
		challenges: 'A private take',
		topics: ['A private interest'],
		packages: ['a-private-package'],
		sources: [{ title: 'Box score', url: 'https://example.com/box' }],
		startSeconds: 30,
	},
]

async function newEpisode(email: string, date = '2026-11-30'): Promise<number> {
	const [listener] = await db.query(
		`INSERT INTO listeners (name, email, timezone, comped) VALUES ('Ana Private', $1, 'UTC', true)
		RETURNING id`,
		[email]
	)
	const [episode] = await db.query(
		`INSERT INTO episodes (listener_id, published_on, title, summary, story_count, segments, turns,
			metrics, audio_url, audio_bytes, duration_seconds)
		VALUES ($1, $2, 'Monday', 'What changed.', 1, $3::jsonb, '[]'::jsonb, '{}'::jsonb, $4, 100, 480)
		RETURNING id`,
		[listener?.['id'], date, JSON.stringify(SEGMENTS), AUDIO]
	)
	return episode?.['id'] as number
}

describe('episode shares', () => {
	it('creates one live share per episode and returns it again instead of a second', async () => {
		const episodeId = await newEpisode('one@example.com')
		const first = await createEpisodeShare(episodeId, newShareId())
		expect(first).toMatch(/^[A-Za-z0-9_-]{22}$/)
		expect(await createEpisodeShare(episodeId, newShareId())).toBe(first)
		const rows = await db.query(`SELECT id FROM episode_shares WHERE episode_id = $1`, [episodeId])
		expect(rows).toEqual([{ id: first }])
	})

	it('finds a live share with public fields only and its audio separately', async () => {
		const episodeId = await newEpisode('two@example.com')
		const shareId = await createEpisodeShare(episodeId, newShareId())
		if (!shareId) throw new Error('fixture')
		const shared = await findSharedEpisode(shareId)
		expect(shared).toEqual({
			title: 'Monday',
			publishedOn: '2026-11-30',
			summary: 'What changed.',
			durationSeconds: 480,
			notes: [
				{
					kind: 'challenge',
					heading: 'Warriors win on the road',
					startSeconds: 30,
					sources: [{ title: 'Box score', url: 'https://example.com/box' }],
				},
			],
		})
		const text = JSON.stringify(shared)
		for (const hidden of [
			'Ana Private',
			'two@example.com',
			'A private take',
			'A private interest',
			'a-private-package',
			'blob.vercel-storage.com',
		]) {
			expect(text).not.toContain(hidden)
		}
		expect(await sharedEpisodeAudio(shareId)).toBe(AUDIO)
	})

	it('misses revoked and unknown shares, and makes a new id after a revoke', async () => {
		const episodeId = await newEpisode('three@example.com')
		const shareId = await createEpisodeShare(episodeId, newShareId())
		if (!shareId) throw new Error('fixture')
		await revokeEpisodeShare(shareId)
		expect(await findSharedEpisode(shareId)).toBeNull()
		expect(await sharedEpisodeAudio(shareId)).toBeNull()
		expect(await findSharedEpisode(newShareId())).toBeNull()
		expect(await sharedEpisodeAudio(newShareId())).toBeNull()

		const again = await createEpisodeShare(episodeId, newShareId())
		expect(again).not.toBeNull()
		expect(again).not.toBe(shareId)
		expect(await findSharedEpisode(again ?? '')).not.toBeNull()
		expect(await findSharedEpisode(shareId)).toBeNull()
	})

	it('shares nothing for an unknown episode and refuses a malformed id', async () => {
		expect(await createEpisodeShare(999_999, newShareId())).toBeNull()
		const episodeId = await newEpisode('four@example.com')
		await expect(createEpisodeShare(episodeId, 'not-a-share-id')).rejects.toThrow()
	})

	it('lists a listener episodes newest first with their live share', async () => {
		const older = await newEpisode('five@example.com', '2026-11-28')
		const [row] = await db.query(`SELECT listener_id FROM episodes WHERE id = $1`, [older])
		const listenerId = row?.['listener_id'] as number
		const [newer] = await db.query(
			`INSERT INTO episodes (listener_id, published_on, title, summary, story_count, segments, turns,
				metrics, audio_url, audio_bytes, duration_seconds)
			VALUES ($1, '2026-11-29', 'Tuesday', 'S', 1, '[]'::jsonb, '[]'::jsonb, '{}'::jsonb, $2, 1, 60)
			RETURNING id`,
			[listenerId, AUDIO]
		)
		const shareId = await createEpisodeShare(older, newShareId())
		expect(await listListenerEpisodeShares(listenerId, 10)).toEqual([
			{ episode_id: newer?.['id'], published_on: '2026-11-29', title: 'Tuesday', share_id: null },
			{ episode_id: older, published_on: '2026-11-28', title: 'Monday', share_id: shareId },
		])
		expect(await listListenerEpisodeShares(listenerId, 1)).toHaveLength(1)
	})
})
