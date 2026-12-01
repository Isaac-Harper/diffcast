import type { Parsed } from './forms'

export const MAX_INTERESTS = 40
export const MAX_TOPIC = 100
export const MAX_TAKE = 500
export const MAX_INTEREST_NOTE = 500

export const INTEREST_FIELDS = {
	topic: 'topic[]',
	take: 'take[]',
	note: 'note[]',
	active: 'active[]',
} as const

export const DEFAULT_INTERESTS = [
	'AI models and agents',
	'Developer tools and web development',
	'Security and privacy',
	'Startups and the tech industry',
	'Science and space',
	'Business and markets',
	'World news',
] as const

function shortenTopic(topic: string): string {
	if (topic.length <= MAX_TOPIC) return topic
	const cut = topic.slice(0, MAX_TOPIC + 1)
	const lastSpace = cut.lastIndexOf(' ')
	return (lastSpace > 0 ? cut.slice(0, lastSpace) : cut.slice(0, MAX_TOPIC)).trim()
}

export function interestsFromText(text: string): string[] {
	const topics: string[] = []
	const seen = new Set<string>()
	for (const item of text.split(/[\n,]/)) {
		const topic = shortenTopic(item.replace(/^\s*[-*\u2022]\s*/, '').trim())
		const key = topic.toLowerCase()
		if (!topic || seen.has(key)) continue
		seen.add(key)
		topics.push(topic)
		if (topics.length === MAX_INTERESTS) break
	}
	return topics.length ? topics : [...DEFAULT_INTERESTS]
}

export interface InterestRow {
	topic: string
	take: string | null
	note: string | null
	active: boolean
}

function strings(form: FormData, key: string): string[] {
	return form.getAll(key).map((value) => (typeof value === 'string' ? value.trim() : ''))
}

export function parseInterestRows(form: FormData): Parsed<InterestRow[]> {
	const topics = strings(form, INTEREST_FIELDS.topic)
	const takes = strings(form, INTEREST_FIELDS.take)
	const notes = strings(form, INTEREST_FIELDS.note)
	const actives = strings(form, INTEREST_FIELDS.active)
	if ([takes, notes, actives].some((column) => column.length !== topics.length)) {
		return { ok: false, error: 'Check the form and try again.' }
	}
	const rows: InterestRow[] = []
	const seen = new Set<string>()
	for (const [index, topic] of topics.entries()) {
		if (!topic) continue
		const key = topic.toLowerCase()
		if (seen.has(key)) continue
		seen.add(key)
		if (topic.length > MAX_TOPIC) {
			return { ok: false, error: `Keep each topic under ${MAX_TOPIC} characters.` }
		}
		const take = takes[index] ?? ''
		if (take.length > MAX_TAKE) {
			return { ok: false, error: `Keep the take on ${topic} under ${MAX_TAKE} characters.` }
		}
		const note = notes[index] ?? ''
		if (note.length > MAX_INTEREST_NOTE) {
			return {
				ok: false,
				error: `Keep the note on ${topic} under ${MAX_INTEREST_NOTE} characters.`,
			}
		}
		rows.push({ topic, take: take || null, note: note || null, active: actives[index] === 'true' })
	}
	if (rows.length > MAX_INTERESTS) {
		return { ok: false, error: `Keep it to ${MAX_INTERESTS} interests.` }
	}
	return { ok: true, input: rows }
}
