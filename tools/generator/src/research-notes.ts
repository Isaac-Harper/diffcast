import { z } from 'zod'
import { SEGMENT_KINDS, sourceSchema } from '../../../shared/contract.ts'
import type { EpisodeFormat } from '../../../shared/contract.ts'
import { log } from './log.ts'

const STORY_TEXT_LIMITS = {
	headline: 200,
	whatHappened: 2000,
	whyItMatters: 1000,
	dates: 200,
	happened: 40,
	challenges: 500,
} as const
const QUIET_DAY_LIMIT = 1000

export const storyNoteSchema = z.object({
	headline: z.string().trim().min(1).max(STORY_TEXT_LIMITS.headline),
	whatHappened: z
		.string()
		.trim()
		.min(1)
		.max(STORY_TEXT_LIMITS.whatHappened)
		.describe('The facts, as the sources state them'),
	whyItMatters: z
		.string()
		.trim()
		.min(1)
		.max(STORY_TEXT_LIMITS.whyItMatters)
		.describe('Why it matters to this listener, judged from their interests, notes and focus'),
	dates: z
		.string()
		.trim()
		.max(STORY_TEXT_LIMITS.dates)
		.describe('When it happened or was published, from the sources'),
	happened: z
		.string()
		.trim()
		.max(STORY_TEXT_LIMITS.happened)
		.describe(
			'The day it happened or was published, as YYYY-MM-DD, from the sources; for a watch story, the day it is expected'
		),
	interests: z
		.array(z.string().trim().min(1).max(100))
		.max(10)
		.describe('Interest topics it serves'),
	packages: z
		.array(z.string().trim().min(1).max(214))
		.max(20)
		.describe('Stack packages it touches'),
	kind: z.enum(SEGMENT_KINDS),
	challenges: z
		.string()
		.trim()
		.max(STORY_TEXT_LIMITS.challenges)
		.nullable()
		.describe('For a challenge story, the take it tests, quoted from the brief; otherwise null'),
	sources: z.array(sourceSchema).min(1).max(10).describe('Pages you fetched that support it'),
})

export const researchNotesSchema = z.object({
	stories: z.array(storyNoteSchema).max(12),
	quietDay: z
		.string()
		.trim()
		.max(QUIET_DAY_LIMIT)
		.describe('If little happened, what you checked and found'),
})

export function clampToSentence(text: string, limit: number): string {
	const trimmed = text.trim()
	if (trimmed.length <= limit) return trimmed
	const cut = trimmed.slice(0, limit)
	const lastStop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('.\n'))
	return lastStop >= limit / 2 ? cut.slice(0, lastStop + 1) : cut.trimEnd()
}

function clampField(record: Record<string, unknown>, field: string, limit: number, label: string) {
	const value = record[field]
	if (typeof value !== 'string' || value.trim().length <= limit) return
	log(
		`research: trimmed ${field} of "${label}" from ${value.trim().length} to at most ${limit} characters`
	)
	record[field] = clampToSentence(value, limit)
}

export function parseResearchNotes(raw: unknown): ResearchNotes {
	if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
		const notes: Record<string, unknown> = { ...raw }
		clampField(notes, 'quietDay', QUIET_DAY_LIMIT, 'quiet day')
		if (Array.isArray(notes['stories'])) {
			notes['stories'] = notes['stories'].map((story: unknown) => {
				if (!story || typeof story !== 'object' || Array.isArray(story)) return story
				const copy: Record<string, unknown> = { ...story }
				const label = typeof copy['headline'] === 'string' ? copy['headline'].slice(0, 80) : 'story'
				for (const [field, limit] of Object.entries(STORY_TEXT_LIMITS)) {
					clampField(copy, field, limit, label)
				}
				return copy
			})
		}
		return researchNotesSchema.parse(notes)
	}
	return researchNotesSchema.parse(raw)
}

export const savedResearchNotesSchema = researchNotesSchema.extend({
	fetched: z.array(sourceSchema),
})

export type Source = z.infer<typeof sourceSchema>
export type StoryNote = z.infer<typeof storyNoteSchema>
export type ResearchNotes = z.infer<typeof researchNotesSchema>
export type SavedResearchNotes = z.infer<typeof savedResearchNotesSchema>

export function normalizeUrl(url: string): string {
	try {
		const parsed = new URL(url)
		parsed.hash = ''
		return parsed.toString().replace(/\/$/, '')
	} catch {
		return url
	}
}

const AGGREGATOR_HOSTS = new Set([
	'daily.dev',
	'app.daily.dev',
	'news.ycombinator.com',
	'reddit.com',
	'www.reddit.com',
	'old.reddit.com',
])

export function isAggregatorUrl(url: string): boolean {
	try {
		const host = new URL(url).hostname.toLowerCase()
		return AGGREGATOR_HOSTS.has(host) || host.endsWith('.reddit.com')
	} catch {
		return false
	}
}

export type NotesWindow = { format: EpisodeFormat; start: string }

const HAPPENED_DATE = /^\d{4}-\d{2}-\d{2}$/

function isCalendarDate(value: string): boolean {
	if (!HAPPENED_DATE.test(value)) return false
	const parsed = new Date(`${value}T00:00:00Z`)
	return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value)
}

export function reconcileNotes(
	notes: ResearchNotes,
	fetched: Source[],
	window: NotesWindow
): SavedResearchNotes {
	const fetchedUrls = new Set(fetched.map((source) => normalizeUrl(source.url)))
	const stories: StoryNote[] = []
	for (const story of notes.stories) {
		const fetchedOnly = story.sources.filter((source) => fetchedUrls.has(normalizeUrl(source.url)))
		const droppedUnfetched = story.sources.length - fetchedOnly.length
		if (droppedUnfetched) {
			log(`research: "${story.headline}" cited ${droppedUnfetched} source(s) it never fetched`)
		}
		const sources = fetchedOnly.filter((source) => !isAggregatorUrl(source.url))
		const droppedAgg = fetchedOnly.length - sources.length
		if (droppedAgg) {
			log(`research: "${story.headline}" dropped ${droppedAgg} aggregator source(s)`)
		}
		if (sources.length === 0) {
			log(`research: dropping "${story.headline}", no fetched primary source supports it`)
			continue
		}
		if (window.format === 'daily') {
			if (!isCalendarDate(story.happened)) {
				log(`research: "${story.headline}" has no usable happened date (${story.happened})`)
			} else if (story.kind !== 'update' && story.happened < window.start) {
				log(
					`research: dropping "${story.headline}", it happened ${story.happened}, before the window (${window.start})`
				)
				continue
			}
		}
		stories.push({ ...story, sources })
	}
	return { ...notes, stories, fetched }
}
