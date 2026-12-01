import type { EpisodeFormat } from '@shared/contract'
import { DUE_END_HOUR } from './due'
import { formatForWeekday, isoWeekdayOf } from './schedule'
import { addDays, localTime, zonedInstant } from './time'

export const LAST_GENERATOR_HOUR = DUE_END_HOUR - 1
export const GENERATOR_RUN_MINUTE = 5
export const FIRST_EPISODE_BUILD_MINUTES = 60
const QUARTER_HOUR_MS = 15 * 60_000

export interface NextEpisode {
	date: string
	format: EpisodeFormat
	readyBy: Date
}

export function nextEpisode(
	now: Date,
	timeZone: string,
	days: readonly number[],
	latestEpisodeDate: string | null
): NextEpisode {
	if (latestEpisodeDate === null) return firstEpisode(now, timeZone)
	const local = localTime(now, timeZone)
	const todayStillOpen =
		(local.hour < LAST_GENERATOR_HOUR ||
			(local.hour === LAST_GENERATOR_HOUR && local.minute < GENERATOR_RUN_MINUTE)) &&
		latestEpisodeDate !== local.date
	for (let offset = todayStillOpen ? 0 : 1; offset <= 7; offset += 1) {
		const date = addDays(local.date, offset)
		const weekday = isoWeekdayOf(date)
		if (days.includes(weekday)) {
			return {
				date,
				format: formatForWeekday(weekday),
				readyBy: zonedInstant(date, DUE_END_HOUR, timeZone),
			}
		}
	}
	throw new Error(`No episode day in ${JSON.stringify(days)}`)
}

export function nextGeneratorRun(now: Date): Date {
	const run = new Date(now)
	run.setUTCSeconds(0, 0)
	run.setUTCMinutes(GENERATOR_RUN_MINUTE)
	if (run.getTime() <= now.getTime()) run.setUTCHours(run.getUTCHours() + 1)
	return run
}

function firstEpisode(now: Date, timeZone: string): NextEpisode {
	const run = nextGeneratorRun(now)
	const built = run.getTime() + FIRST_EPISODE_BUILD_MINUTES * 60_000
	return {
		date: localTime(run, timeZone).date,
		format: 'daily',
		readyBy: new Date(Math.ceil(built / QUARTER_HOUR_MS) * QUARTER_HOUR_MS),
	}
}

const FORMAT_NAMES: Record<EpisodeFormat, string> = {
	daily: 'daily news',
	weekly_recap: 'week in review',
	week_ahead: 'week ahead',
}

function relativeDay(now: Date, date: string, timeZone: string): string | null {
	const today = localTime(now, timeZone).date
	if (date === today) return 'Today'
	if (date === addDays(today, 1)) return 'Tomorrow'
	return null
}

export function describeNextEpisode(now: Date, next: NextEpisode, timeZone: string): string {
	const day = next.readyBy.toLocaleDateString('en-US', {
		weekday: 'long',
		month: 'long',
		day: 'numeric',
		timeZone,
	})
	const time = next.readyBy.toLocaleTimeString('en-US', {
		hour: 'numeric',
		minute: '2-digit',
		timeZone,
		timeZoneName: 'short',
	})
	const relative = relativeDay(now, next.date, timeZone)
	const when = relative ? `${relative}, ${day}` : day
	return `${when}, by ${time} (${FORMAT_NAMES[next.format]})`
}
