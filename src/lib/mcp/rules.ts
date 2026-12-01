import { z } from 'zod'
import { USEFUL } from '../episode-types'
import { MAX_INTEREST_NOTE, MAX_INTERESTS, MAX_TAKE, MAX_TOPIC } from '../interests'
import { FEEDBACK_KINDS, hasControlCharacters, MAX_FEEDBACK_MESSAGE } from '../product-feedback'

export const MAX_PACKAGES = 200
export const MAX_CONTEXT_TOPICS = 20
export const MAX_SUMMARY = 300
export const MAX_EPISODES = 14

const PROJECT = /^[a-z0-9._/-]{1,80}$/
const ECOSYSTEM_PREFIX = /^(npm|pypi|cargo|go|rubygems):/
const PACKAGE_PATTERNS = [
	/^(@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*$/,
	/^[A-Za-z0-9]([A-Za-z0-9._-]*[A-Za-z0-9])?$/,
	/^[A-Za-z][A-Za-z0-9_-]{0,63}$/,
	/^[a-z0-9.-]+\.[a-z]{2,}(\/[A-Za-z0-9._~-]+)+$/,
]
const FORBIDDEN = /[\s"'`{}[\];<>\\]/
const PLAIN_WORDS = /^[\p{L}\p{N}][\p{L}\p{N} .,:;!?%+#&'"()/-]*$/u
const SECRET_PATTERN =
	/\b(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{10,}\b|\bgh[pousr]_[A-Za-z0-9]{16,}\b|\bgithub_pat_[A-Za-z0-9_]{20,}\b|\bAKIA[0-9A-Z]{16}\b|\bxox[baprs]-[A-Za-z0-9-]{10,}\b|\bBearer\s+[A-Za-z0-9._~+/-]{16,}\b|-----BEGIN\s+[A-Z ]+PRIVATE KEY-----/i
const CODE_SNIPPET =
	/\b(?:SELECT\s+.+\s+FROM|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|CREATE\s+TABLE|DROP\s+TABLE)\b/i

export const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const
export type DayKey = (typeof DAY_KEYS)[number]

export function containsSecretOrCode(value: string): boolean {
	return SECRET_PATTERN.test(value) || CODE_SNIPPET.test(value)
}

export function isPlausiblePackage(value: string): boolean {
	if (value.length === 0 || value.length > 214 || FORBIDDEN.test(value)) return false
	if (containsSecretOrCode(value)) return false
	const name = value.replace(ECOSYSTEM_PREFIX, '')
	return name.length > 0 && PACKAGE_PATTERNS.some((pattern) => pattern.test(name))
}

export function isPlainWords(value: string): boolean {
	return PLAIN_WORDS.test(value) && !/[\n\r]/.test(value) && !containsSecretOrCode(value)
}

const projectSchema = z
	.string()
	.trim()
	.toLowerCase()
	.regex(PROJECT, 'project must be 1 to 80 characters of a-z, 0-9, dot, underscore, slash or dash')
	.refine((value) => !containsSecretOrCode(value), 'Do not send secrets or credentials.')

const topicSchema = z
	.string()
	.trim()
	.min(1)
	.max(MAX_TOPIC)
	.refine(isPlainWords, 'Topics are plain words, one line each.')

export const pushContextInput = z.object({
	project: projectSchema.describe(
		'A repo name or alias for what you are working on, e.g. acme/api.'
	),
	packages: z
		.array(
			z
				.string()
				.trim()
				.refine(
					isPlausiblePackage,
					'Each package must be a plain package name, e.g. next or npm:next.'
				)
		)
		.max(MAX_PACKAGES)
		.optional()
		.describe(
			'Package names the project depends on, optionally prefixed npm:, pypi:, cargo:, go: or rubygems:.'
		),
	topics: z
		.array(topicSchema)
		.max(MAX_CONTEXT_TOPICS)
		.optional()
		.describe('Technical topics the work touches this week, in plain words.'),
	summary: z
		.string()
		.trim()
		.max(MAX_SUMMARY)
		.refine(
			(value) => value === '' || isPlainWords(value),
			'Keep the summary to one line of plain words.'
		)
		.optional()
		.describe('What the developer is doing, in plain words. Never read out in an episode.'),
})

export const clearContextInput = z.object({
	project: projectSchema.optional().describe('Clear only this project. Omit to clear everything.'),
})

const interestInput = z.object({
	topic: topicSchema,
	take: z.string().trim().max(MAX_TAKE).optional(),
	note: z.string().trim().max(MAX_INTEREST_NOTE).optional(),
	active: z.boolean().optional(),
})

export const setInterestsInput = z.object({
	interests: z.array(interestInput).min(1).max(MAX_INTERESTS),
})

export const addInterestInput = interestInput

export const removeInterestInput = z.object({ topic: z.string().trim().min(1).max(MAX_TOPIC) })

export const setDaysInput = z.object({
	days: z.array(z.enum(DAY_KEYS)).min(1).max(7),
})

export const listEpisodesInput = z.object({
	limit: z.number().int().min(1).max(MAX_EPISODES).optional(),
})

export const sendFeedbackInput = z
	.object({
		kind: z.enum(FEEDBACK_KINDS).describe('bug, idea or other.'),
		message: z
			.string()
			.trim()
			.min(1)
			.max(MAX_FEEDBACK_MESSAGE)
			.refine((value) => !hasControlCharacters(value), 'Send plain text.')
			.refine((value) => !containsSecretOrCode(value), 'Do not send secrets or code.')
			.describe('The feedback in plain words, as the listener would say it.'),
		episode_date: z
			.string()
			.regex(/^\d{4}-\d{2}-\d{2}$/, 'episode_date must be YYYY-MM-DD')
			.optional()
			.describe('The date of the episode this is about, from list_episodes.'),
		useful: z
			.enum(USEFUL)
			.optional()
			.describe('Rate that episode: up or down. Needs episode_date.'),
	})
	.refine((input) => input.useful === undefined || input.episode_date !== undefined, {
		message: 'useful needs episode_date',
		path: ['useful'],
	})

export const noInput = z.object({})

export function dayNumbers(days: readonly DayKey[]): number[] {
	return [...new Set(days.map((day) => DAY_KEYS.indexOf(day) + 1))].sort((a, b) => a - b)
}

export function dayKeys(days: readonly number[]): DayKey[] {
	return days.map((day) => {
		const key = DAY_KEYS[day - 1]
		if (!key) throw new Error(`Not an ISO weekday: ${day}`)
		return key
	})
}
