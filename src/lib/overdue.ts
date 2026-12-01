import { firstEpisodeDay } from './due'
import { isoWeekday } from './schedule'
import { localTime } from './time'

export const OVERDUE_FROM_MINUTE = 5 * 60 + 30
export const OVERDUE_UNTIL_MINUTE = 7 * 60
export const FIRST_EPISODE_GRACE_MS = 2 * 60 * 60 * 1000

export interface OverdueCandidate {
	listenerId: number
	date: string
	timezone: string
}

export function overdueCandidates<
	T extends { id: number; timezone: string; days: readonly number[] },
>(
	listeners: T[],
	now: Date,
	awaitingFirstEpisodeSince: (listenerId: number) => Date | null
): OverdueCandidate[] {
	return listeners.flatMap((listener) => {
		const waitingSince = awaitingFirstEpisodeSince(listener.id)
		if (waitingSince !== null) {
			if (now.getTime() - waitingSince.getTime() < FIRST_EPISODE_GRACE_MS) return []
			const { date } = firstEpisodeDay(now, listener.timezone)
			return [{ listenerId: listener.id, date, timezone: listener.timezone }]
		}
		const local = localTime(now, listener.timezone)
		const minuteOfDay = local.hour * 60 + local.minute
		if (minuteOfDay < OVERDUE_FROM_MINUTE || minuteOfDay >= OVERDUE_UNTIL_MINUTE) return []
		if (!listener.days.includes(isoWeekday(local.weekday))) return []
		return [{ listenerId: listener.id, date: local.date, timezone: listener.timezone }]
	})
}
