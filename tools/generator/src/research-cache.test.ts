import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
	formatCachedTopicsSection,
	isCacheableStory,
	readCachedTopics,
	writeCachedTopics,
} from './research-cache.ts'
import type { SavedResearchNotes, StoryNote } from './research-notes.ts'

const dirs: string[] = []

async function tempDir(): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), 'diffcast-topic-cache-'))
	dirs.push(dir)
	return dir
}

afterEach(async () => {
	await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

function story(overrides: Partial<StoryNote> = {}): StoryNote {
	return {
		headline: 'Postgres 18 beta ships',
		whatHappened: 'The Postgres team released 18 beta 1 with async I/O.',
		whyItMatters: 'Faster sequential scans.',
		dates: '2026-12-01',
		happened: '2026-12-01',
		interests: ['Open source'],
		packages: [],
		kind: 'news',
		challenges: null,
		sources: [
			{ title: 'Postgres release notes', url: 'https://postgresql.org/about/news/18-beta/' },
		],
		...overrides,
	}
}

describe('research-cache', () => {
	it('caches only public non-stack non-challenge non-work-context stories', () => {
		const wc = new Set(['mcp servers'])
		expect(isCacheableStory(story(), wc)).toBe(true)
		expect(isCacheableStory(story({ kind: 'watch' }), wc)).toBe(true)
		expect(isCacheableStory(story({ kind: 'stack', packages: ['next'] }), wc)).toBe(false)
		expect(isCacheableStory(story({ packages: ['next'] }), wc)).toBe(false)
		expect(isCacheableStory(story({ kind: 'challenge', challenges: 'my take' }), wc)).toBe(false)
		expect(isCacheableStory(story({ challenges: 'my take' }), wc)).toBe(false)
		expect(isCacheableStory(story({ interests: ['MCP servers'] }), wc)).toBe(false)
	})

	it('writes and reads per-topic daily cache entries with verified sources', async () => {
		const dir = await tempDir()
		const notes: SavedResearchNotes = {
			stories: [
				story(),
				story({
					headline: 'Private stack story',
					kind: 'stack',
					packages: ['next'],
					interests: ['Web platform'],
					sources: [{ title: 'Next changelog', url: 'https://nextjs.org/blog/next-16' }],
				}),
			],
			quietDay: '',
			fetched: [
				{ title: 'Postgres release notes', url: 'https://postgresql.org/about/news/18-beta/' },
				{ title: 'Next changelog', url: 'https://nextjs.org/blog/next-16' },
			],
		}
		const saved = await writeCachedTopics(
			dir,
			{
				date: '2026-12-01',
				format: 'daily',
				interests: [
					{ topic: 'Open source', take: null, note: null },
					{ topic: 'Web platform', take: null, note: null },
				],
				workContext: [],
			},
			notes
		)
		expect(saved).toBe(1)

		const loaded = await readCachedTopics(dir, '2026-12-01', ['open source', 'Web platform'])
		expect(loaded.entries).toHaveLength(1)
		expect(loaded.entries[0]?.topic).toBe('Open source')
		expect(loaded.entries[0]?.stories[0]?.headline).toBe('Postgres 18 beta ships')
		expect(loaded.sources).toEqual([
			{ title: 'Postgres release notes', url: 'https://postgresql.org/about/news/18-beta/' },
		])
		expect(formatCachedTopicsSection(loaded.entries)).toContain('Shared topic research')
	})
})
