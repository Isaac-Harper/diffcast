import { z } from 'zod'
import type { Parsed } from './forms'
import { normalizeDays } from './schedule'
import { parseStack } from './stack-parser'
import { Throttle } from './throttle'
import { isTimeZone } from './time'

export const MAX_STACK_TEXT = 20000
export const MAX_INTERESTS_TEXT = 2000

const SIGNUP_REF = /^[a-z0-9-]{1,40}$/

export const signupAttempts = new Throttle(5, 10 * 60 * 1000)

export interface SignupInput {
	email: string
	timezone: string
	interestsText: string
	stackText: string
	days: number[]
	signupRef: string | null
}

const signupSchema = z.object({
	email: z
		.string()
		.trim()
		.max(320, 'Enter a valid email address.')
		.pipe(z.email('Enter a valid email address.')),
	timezone: z
		.string()
		.trim()
		.max(100, 'Pick a valid time zone, such as America/New_York.')
		.refine(isTimeZone, 'Pick a valid time zone, such as America/New_York.'),
	interestsText: z
		.string()
		.trim()
		.max(
			MAX_INTERESTS_TEXT,
			`Keep what you want to hear about under ${MAX_INTERESTS_TEXT} characters.`
		),
	stackText: z
		.string()
		.trim()
		.max(MAX_STACK_TEXT, `Keep the stack under ${MAX_STACK_TEXT} characters.`),
})

export function parseSignupRef(value: unknown): string | null {
	return typeof value === 'string' && SIGNUP_REF.test(value) ? value : null
}

function field(form: FormData, key: string): string {
	const value = form.get(key)
	return typeof value === 'string' ? value : ''
}

export function parseSignupForm(form: FormData): Parsed<SignupInput> {
	const parsed = signupSchema.safeParse({
		email: field(form, 'email'),
		timezone: field(form, 'timezone'),
		interestsText: field(form, 'interests'),
		stackText: field(form, 'stack'),
	})
	if (!parsed.success) {
		return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the form and try again.' }
	}
	const days = normalizeDays(form.getAll('days'))
	if (!days) return { ok: false, error: 'Pick at least one day.' }
	if (parsed.data.stackText) {
		const stack = parseStack(parsed.data.stackText)
		if (!stack.ok) return { ok: false, error: stack.error }
	}
	return { ok: true, input: { ...parsed.data, days, signupRef: parseSignupRef(form.get('ref')) } }
}

export function nameFromEmail(email: string): string {
	const local = (email.split('@')[0] ?? '').split('+')[0] ?? ''
	const words = local.split(/[._-]+/).filter(Boolean)
	if (words.length === 0) return local
	return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
}
