import type { EpisodeFormat } from '../../../shared/contract.ts'

const RETRY_WINDOW_START_MINUTE = 3 * 60
const RETRY_WINDOW_END_MINUTE = 5 * 60

export function localMinuteOfDay(now: Date, timezone: string): number {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone: timezone,
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23',
	}).formatToParts(now)
	const part = (type: 'hour' | 'minute'): number => {
		const value = parts.find((entry) => entry.type === type)?.value
		if (value === undefined) throw new Error(`Missing ${type} for ${timezone}`)
		return Number(value)
	}
	return part('hour') * 60 + part('minute')
}

export function formatMinuteOfDay(minute: number): string {
	const pad = (value: number): string => String(value).padStart(2, '0')
	return `${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`
}

export function shouldRetryEmptyDaily(input: {
	format: EpisodeFormat
	storyCount: number
	timezone: string
	now: Date
}): boolean {
	if (input.format !== 'daily' || input.storyCount > 0) return false
	const minute = localMinuteOfDay(input.now, input.timezone)
	return minute >= RETRY_WINDOW_START_MINUTE && minute < RETRY_WINDOW_END_MINUTE
}

export function emptyDailyRetryMessage(now: Date, timezone: string): string {
	return `0 stories at ${formatMinuteOfDay(localMinuteOfDay(now, timezone))}, retrying at the next hourly run`
}
