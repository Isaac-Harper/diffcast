import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import type { DueListener } from '../../../shared/contract.ts'
import { log } from './log.ts'
import { normalizeUrl, storyNoteSchema } from './research-notes.ts'
import type { SavedResearchNotes, Source, StoryNote } from './research-notes.ts'
import { ensureDirectory, writeJsonFile } from './work-directory.ts'

const cachedStorySchema = storyNoteSchema.pick({
	headline: true,
	whatHappened: true,
	dates: true,
	kind: true,
	sources: true,
})

const topicCacheEntrySchema = z.object({
	date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
	topic: z.string().min(1),
	stories: z.array(cachedStorySchema).max(6),
	cachedAt: z.string(),
})

export type CachedStory = z.infer<typeof cachedStorySchema>
export type TopicCacheEntry = z.infer<typeof topicCacheEntrySchema>

export function normalizeTopicKey(topic: string): string {
	return topic.trim().toLowerCase().replace(/\s+/g, ' ')
}

export function topicCachePath(cacheDirectory: string, date: string, topic: string): string {
	const key = normalizeTopicKey(topic)
	const hash = createHash('sha256').update(key).digest('hex').slice(0, 16)
	return join(cacheDirectory, date, `${hash}.json`)
}

export function isCacheableStory(
	story: StoryNote,
	workContextTopics: ReadonlySet<string>
): boolean {
	if (story.kind !== 'news' && story.kind !== 'watch') return false
	if (story.packages.length > 0) return false
	if (story.challenges !== null) return false
	if (story.sources.length === 0) return false
	if (story.interests.length === 0) return false
	for (const topic of story.interests) {
		if (workContextTopics.has(normalizeTopicKey(topic))) return false
	}
	return true
}

export async function readCachedTopics(
	cacheDirectory: string,
	date: string,
	topics: readonly string[]
): Promise<{ entries: TopicCacheEntry[]; sources: Source[] }> {
	const entries: TopicCacheEntry[] = []
	const sources: Source[] = []
	const seenUrls = new Set<string>()
	const seenTopics = new Set<string>()
	for (const topic of topics) {
		const key = normalizeTopicKey(topic)
		if (!key || seenTopics.has(key)) continue
		seenTopics.add(key)
		const file = topicCachePath(cacheDirectory, date, topic)
		let raw: string
		try {
			raw = await readFile(file, 'utf8')
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue
			throw error
		}
		const parsed = topicCacheEntrySchema.safeParse(JSON.parse(raw))
		if (!parsed.success || parsed.data.stories.length === 0) continue
		entries.push(parsed.data)
		for (const story of parsed.data.stories) {
			for (const source of story.sources) {
				const normalized = normalizeUrl(source.url)
				if (seenUrls.has(normalized)) continue
				seenUrls.add(normalized)
				sources.push(source)
			}
		}
	}
	return { entries, sources }
}

export async function writeCachedTopics(
	cacheDirectory: string,
	listener: Pick<DueListener, 'date' | 'format' | 'interests' | 'workContext'>,
	notes: SavedResearchNotes
): Promise<number> {
	if (listener.format !== 'daily') return 0
	const activeTopics = new Map<string, string>()
	for (const interest of listener.interests) {
		activeTopics.set(normalizeTopicKey(interest.topic), interest.topic)
	}
	const workContextTopics = new Set<string>()
	for (const context of listener.workContext) {
		for (const topic of context.topics) workContextTopics.add(normalizeTopicKey(topic))
	}
	const grouped = new Map<string, { topic: string; stories: CachedStory[] }>()
	for (const story of notes.stories) {
		if (!isCacheableStory(story, workContextTopics)) continue
		const cachedStory: CachedStory = {
			headline: story.headline,
			whatHappened: story.whatHappened,
			dates: story.dates,
			kind: story.kind,
			sources: story.sources,
		}
		for (const rawTopic of story.interests) {
			const key = normalizeTopicKey(rawTopic)
			const canonical = activeTopics.get(key)
			if (!canonical) continue
			const bucket = grouped.get(key) ?? { topic: canonical, stories: [] }
			if (!bucket.stories.some((existing) => existing.headline === cachedStory.headline)) {
				bucket.stories.push(cachedStory)
			}
			grouped.set(key, bucket)
		}
	}
	if (grouped.size === 0) return 0
	await ensureDirectory(join(cacheDirectory, listener.date))
	let written = 0
	for (const { topic, stories } of grouped.values()) {
		const file = topicCachePath(cacheDirectory, listener.date, topic)
		const existing = await readCachedTopics(cacheDirectory, listener.date, [topic])
		const merged = [...(existing.entries[0]?.stories ?? [])]
		for (const story of stories) {
			if (merged.length >= 6) break
			if (!merged.some((item) => item.headline === story.headline)) merged.push(story)
		}
		const entry: TopicCacheEntry = {
			date: listener.date,
			topic,
			stories: merged,
			cachedAt: new Date().toISOString(),
		}
		await writeJsonFile(file, entry)
		written += 1
	}
	if (written > 0) log(`topic cache: saved ${written} topic(s) for ${listener.date}`)
	return written
}

export function formatCachedTopicsSection(entries: readonly TopicCacheEntry[]): string {
	if (entries.length === 0) return ''
	const payload = entries.map((entry) => ({
		topic: entry.topic,
		stories: entry.stories,
	}))
	return [
		'## Shared topic research from earlier today',
		'',
		'These public-topic stories and primary sources were already fetched and verified today. You may reuse their verified facts and source URLs directly without re-fetching them, and spend your remaining search and fetch budget on uncached topics, stack packages, work context, and takes to challenge:',
		'',
		'```json',
		JSON.stringify(payload, null, 2),
		'```',
	].join('\n')
}
