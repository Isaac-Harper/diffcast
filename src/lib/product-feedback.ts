export const FEEDBACK_KINDS = ['bug', 'idea', 'other'] as const
export const FEEDBACK_SOURCES = ['web', 'agent'] as const
export const MAX_FEEDBACK_MESSAGE = 2000
export const FEEDBACK_PER_HOUR = 10

export type FeedbackKind = (typeof FEEDBACK_KINDS)[number]
export type FeedbackSource = (typeof FEEDBACK_SOURCES)[number]

export function hasControlCharacters(value: string): boolean {
	return /\p{Cc}/u.test(value.replace(/[\n\r\t]/g, ''))
}
