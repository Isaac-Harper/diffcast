import { describe, expect, it, vi } from 'vitest'
import { listenerEpisodeOnDate } from './episodes'
import { addFeedback, recentEpisodeNotes } from './feedback'
import { addProductFeedback, listProductFeedback } from './product-feedback'

vi.mock('../db', async () => {
	const { createTestDatabase } = await import('@/test/pglite')
	return createTestDatabase()
})

const db = (await import('../db')) as unknown as {
	query: (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>
}

async function newListener(email: string): Promise<number> {
	const [row] = await db.query(
		`INSERT INTO listeners (name, email, timezone, comped) VALUES ('L', $1, 'UTC', true) RETURNING id`,
		[email]
	)
	return row?.['id'] as number
}

describe('product feedback', () => {
	it('stores feedback newest first with the listener email, and keeps it when the listener goes', async () => {
		const listenerId = await newListener('fb@example.com')
		await addProductFeedback({
			listenerId,
			source: 'web',
			kind: 'bug',
			message: 'Player stalls',
			page: '/account',
		})
		await addProductFeedback({
			listenerId,
			source: 'agent',
			kind: 'idea',
			message: 'More markets',
			page: null,
		})
		const rows = await listProductFeedback(200)
		expect(rows.map((row) => [row.kind, row.source, row.listener_email])).toEqual([
			['idea', 'agent', 'fb@example.com'],
			['bug', 'web', 'fb@example.com'],
		])
		await db.query('DELETE FROM listeners WHERE id = $1', [listenerId])
		const kept = await listProductFeedback(200)
		expect(kept.map((row) => [row.listener_id, row.listener_email])).toEqual([
			[null, null],
			[null, null],
		])
	})

	it('refuses rows the checks forbid', async () => {
		const base = { listenerId: null, source: 'web', kind: 'bug', message: 'x', page: null } as const
		for (const bad of [
			{ ...base, source: 'email' },
			{ ...base, kind: 'praise' },
			{ ...base, message: '' },
			{ ...base, message: 'x'.repeat(2001) },
			{ ...base, page: 'https://diffcast.fm/account' },
		]) {
			await expect(
				addProductFeedback(bad as Parameters<typeof addProductFeedback>[0]),
				JSON.stringify(bad).slice(0, 80)
			).rejects.toThrow()
		}
	})

	it('finds a listener episode by date and lists episode notes only', async () => {
		const one = await newListener('one@example.com')
		const two = await newListener('two@example.com')
		const [episode] = await db.query(
			`INSERT INTO episodes (listener_id, published_on, title, summary, story_count, segments, turns, metrics, audio_url, audio_bytes, duration_seconds)
			VALUES ($1, '2026-11-20', 'Ep', 'S', 1, '[]'::jsonb, '[]'::jsonb, '{}'::jsonb, 'https://a.private.blob.vercel-storage.com/episodes/1/a.mp3', 100, 60)
			RETURNING id`,
			[one]
		)
		const episodeId = episode?.['id'] as number
		expect(await listenerEpisodeOnDate(one, '2026-11-20')).toBe(episodeId)
		expect(await listenerEpisodeOnDate(two, '2026-11-20')).toBeNull()
		expect(await listenerEpisodeOnDate(one, '2026-11-21')).toBeNull()
		await addFeedback(episodeId, { listened: 'yes', useful: 'up', note: '' })
		await addFeedback(episodeId, { listened: 'partly', useful: 'down', note: 'Too long' })
		const notes = await recentEpisodeNotes(100)
		expect(notes).toHaveLength(1)
		expect(notes[0]).toMatchObject({
			episode_id: episodeId,
			published_on: '2026-11-20',
			listener_id: one,
			note: 'Too long',
		})
	})
})
