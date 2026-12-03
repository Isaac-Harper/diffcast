import { isValidElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GET as audio, HEAD as audioHead } from '@/app/api/share/[shareId]/audio/route'
import { newShareId } from '@/lib/episode-share'
import { hashFeedToken } from '@/lib/feed-tokens'
import { shareMisses } from '@/lib/share-access'
import { createEpisodeShare, revokeEpisodeShare } from '@/lib/store/episode-shares'
import { SharedEpisodeView, ShareCta } from './shared-episode'

vi.mock('@/lib/db', async () => {
	const { createTestDatabase } = await import('@/test/pglite')
	return createTestDatabase()
})
vi.mock('next/headers', () => ({
	headers: async () => new Headers({ 'x-forwarded-for': '192.0.2.44', host: 'diffcast.fm' }),
}))
vi.mock('next/server', async (importOriginal) => ({
	...(await importOriginal<typeof import('next/server')>()),
	connection: async () => undefined,
}))
vi.mock('@/lib/blob', () => ({
	signedAudioUrl: async (url: string, operation: string) => `${url}?signed=${operation}`,
}))

const db = (await import('@/lib/db')) as unknown as {
	query: (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>
}

let fixtures = 0
const AUDIO = 'https://abc123.private.blob.vercel-storage.com/episodes/1/2026-11-30-x1.mp3'

const PRIVATE = [
	'Ana Private',
	'ana.private@example.com',
	'Private interest topic',
	'Private take on agents',
	'Private interest note',
	'private-internal-package',
	'Private feedback note',
	'Private transcript line',
	'/l/',
	'/account',
	'/api/feed',
	'/api/audio',
	'blob.vercel-storage.com',
	'cus_private',
	'stripe',
]

async function sharedEpisode(): Promise<string> {
	fixtures += 1
	const feedToken = String(fixtures).padStart(64, 'f')
	PRIVATE.push(feedToken, hashFeedToken(feedToken))
	const [listener] = await db.query(
		`INSERT INTO listeners (name, email, timezone, focus, stack, comped, stripe_customer_id)
		VALUES ('Ana Private', 'ana.private@example.com', 'UTC', 'Private focus',
			'[{"name":"private-internal-package","ecosystem":"npm"}]'::jsonb, true, $1)
		RETURNING id`,
		[`cus_private_${fixtures}`]
	)
	const listenerId = listener?.['id'] as number
	await db.query(
		`INSERT INTO interests (listener_id, topic, take, note, sort)
		VALUES ($1, 'Private interest topic', 'Private take on agents', 'Private interest note', 0)`,
		[listenerId]
	)
	await db.query(
		`INSERT INTO feed_tokens (listener_id, label, token_hash) VALUES ($1, 'Overcast', $2)`,
		[listenerId, hashFeedToken(feedToken)]
	)
	const segments = [
		{
			heading: 'Coding agents get retries',
			kind: 'challenge',
			challenges: 'Private take on agents',
			topics: ['Private interest topic'],
			packages: ['private-internal-package'],
			sources: [{ title: 'Release post', url: 'https://example.com/release' }],
			startSeconds: 65,
		},
		{
			heading: 'Markets wait on the Fed',
			kind: 'watch',
			challenges: null,
			topics: ['Private interest topic'],
			packages: [],
			sources: [{ title: 'FOMC calendar', url: 'https://example.com/fomc' }],
		},
	]
	const [episode] = await db.query(
		`INSERT INTO episodes (listener_id, published_on, title, summary, story_count, segments, turns,
			metrics, audio_url, audio_bytes, duration_seconds)
		VALUES ($1, '2026-11-30', 'Agents get retries, markets wait', 'Two stories that moved.', 2,
			$2::jsonb, '[{"speaker":"host","text":"Private transcript line"}]'::jsonb,
			'{"model":"m","llmCostUsd":0.4}'::jsonb, $3, 100, 512)
		RETURNING id`,
		[listenerId, JSON.stringify(segments), AUDIO]
	)
	const episodeId = episode?.['id'] as number
	await db.query(
		`INSERT INTO feedback (episode_id, listened, useful, note)
		VALUES ($1, 'yes', 'up', 'Private feedback note')`,
		[episodeId]
	)
	const shareId = await createEpisodeShare(episodeId, newShareId())
	if (!shareId) throw new Error('fixture')
	return shareId
}

async function renderPage(shareId: string, ref?: string): Promise<{ html: string; props: string }> {
	const searchParams = Promise.resolve(ref === undefined ? {} : { ref })
	const view = await SharedEpisodeView({ params: Promise.resolve({ shareId }) })
	const cta = await ShareCta({ searchParams })
	if (!isValidElement(view)) throw new Error('The view rendered nothing')
	return {
		html: renderToStaticMarkup(
			<>
				{cta}
				{view}
			</>
		),
		props: JSON.stringify(view.props),
	}
}

function audioRequest(shareId: string, method = 'GET'): Request {
	return new Request(`https://diffcast.fm/api/share/${shareId}/audio`, {
		method,
		headers: { 'x-forwarded-for': '192.0.2.45' },
	})
}

function audioParams(shareId: string) {
	return { params: Promise.resolve({ shareId }) }
}

beforeEach(() => {
	shareMisses.clear()
})

describe('shared episode page', () => {
	it('shows the episode, its notes and sources, and nothing about the listener', async () => {
		const shareId = await sharedEpisode()
		const { html, props } = await renderPage(shareId)
		expect(html).toContain('Agents get retries, markets wait')
		expect(html).toContain('Mon, Nov 30, 2026')
		expect(html).toContain('Two stories that moved.')
		expect(html).toContain('Coding agents get retries')
		expect(html).toContain('href="https://example.com/release"')
		expect(html).toContain('FOMC calendar')
		expect(html).toContain('1:05')
		expect(html).toContain(`src="/api/share/${shareId}/audio"`)
		expect(html).toContain('href="/start?ref=share"')
		expect(html).toContain('Get your own')
		for (const hidden of PRIVATE) {
			expect(html, hidden).not.toContain(hidden)
			expect(props, hidden).not.toContain(hidden)
		}
	})

	it('passes a valid ref to the call to action and ignores an invalid one', async () => {
		const shareId = await sharedEpisode()
		expect((await renderPage(shareId, 'cold-dec')).html).toContain('href="/start?ref=cold-dec"')
		expect((await renderPage(shareId, 'Cold Dec')).html).toContain('href="/start?ref=share"')
	})

	it('is not found for unknown, malformed and revoked ids, and counts each miss', async () => {
		const shareId = await sharedEpisode()
		await revokeEpisodeShare(shareId)
		for (const id of [shareId, newShareId(), 'short', '../x']) {
			await expect(renderPage(id), id).rejects.toMatchObject({
				digest: 'NEXT_HTTP_ERROR_FALLBACK;404',
			})
		}
		expect(shareMisses.blocked('192.0.2.44')).toBe(false)
		for (let index = 0; index < 6; index += 1) shareMisses.add('192.0.2.44')
		expect(shareMisses.blocked('192.0.2.44')).toBe(true)
		const live = await sharedEpisode()
		await expect(renderPage(live)).rejects.toMatchObject({
			digest: 'NEXT_HTTP_ERROR_FALLBACK;404',
		})
	})
})

describe('shared episode audio', () => {
	it('redirects to a signed url without listener fields in the response', async () => {
		const shareId = await sharedEpisode()
		const response = await audio(audioRequest(shareId), audioParams(shareId))
		expect(response.status).toBe(302)
		expect(response.headers.get('location')).toBe(`${AUDIO}?signed=get`)
		expect(response.headers.get('cache-control')).toBe('no-store')
		expect(response.headers.get('referrer-policy')).toBe('no-referrer')
		const exposed = JSON.stringify([...response.headers]) + (await response.text())
		for (const hidden of PRIVATE.filter((value) => value !== 'blob.vercel-storage.com')) {
			expect(exposed, hidden).not.toContain(hidden)
		}
		const head = await audioHead(audioRequest(shareId, 'HEAD'), audioParams(shareId))
		expect(head.headers.get('location')).toBe(`${AUDIO}?signed=head`)
	})

	it('answers 404 for revoked, unknown and malformed ids and 429 once throttled', async () => {
		const shareId = await sharedEpisode()
		await revokeEpisodeShare(shareId)
		for (const id of [shareId, newShareId(), 'short']) {
			const response = await audio(audioRequest(id), audioParams(id))
			expect(response.status, id).toBe(404)
			expect(response.headers.get('location')).toBeNull()
			expect(await response.text()).toBe('Not found')
		}
		for (let index = 0; index < 7; index += 1) shareMisses.add('192.0.2.45')
		const live = await sharedEpisode()
		const throttled = await audio(audioRequest(live), audioParams(live))
		expect(throttled.status).toBe(429)
	})
})
