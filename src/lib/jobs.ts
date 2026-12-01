import type { DueListener } from '@shared/contract'
import { selectDue } from './due'
import { activeInterests } from './store/interests'
import {
	existingEpisodeKeys,
	lastEpisodeDates,
	listenersAwaitingFirstEpisode,
	recentEpisodesForListeners,
	recentFeedbackNotesForListeners,
} from './store/episodes'
import { listServedListeners } from './store/listeners'
import { activeWorkContext } from './store/work-context'

export const RECENT_EPISODES = 15
export const RECENT_FEEDBACK = 10

export async function dueListeners(now: Date, limit?: number): Promise<DueListener[]> {
	const listeners = await listServedListeners()
	const waiting = await listenersAwaitingFirstEpisode(listeners.map((listener) => listener.id))
	const candidates = selectDue(
		listeners,
		now,
		() => false,
		(listenerId) => waiting.has(listenerId)
	)
	const existing = await existingEpisodeKeys(
		candidates.map(({ listener, date }) => ({ listenerId: listener.id, date }))
	)
	const allDue = candidates.filter(({ listener, date }) => !existing.has(`${listener.id}:${date}`))
	const due = limit !== undefined ? allDue.slice(0, limit) : allDue
	const pairs = due.map(({ listener, date }) => ({ listenerId: listener.id, date }))
	const ids = due.map(({ listener }) => listener.id)
	const [interests, lastDates, contexts, recentByListener, feedbackByListener] = await Promise.all([
		activeInterests(ids),
		lastEpisodeDates(pairs),
		activeWorkContext(ids),
		recentEpisodesForListeners(ids, RECENT_EPISODES),
		recentFeedbackNotesForListeners(ids, RECENT_FEEDBACK),
	])
	return due.map(({ listener, date, format }) => {
		const listenerInterests = interests.get(listener.id)
		if (!listenerInterests) throw new Error(`No interests entry for listener ${listener.id}`)
		const workContext = contexts.get(listener.id)
		if (!workContext) throw new Error(`No work context entry for listener ${listener.id}`)
		return {
			listenerId: listener.id,
			date,
			format,
			since: lastDates.get(listener.id) ?? null,
			timezone: listener.timezone,
			minutes: listener.minutes,
			stack: listener.stack,
			focus: listener.focus,
			interests: listenerInterests,
			recent: recentByListener.get(listener.id) ?? [],
			feedback: feedbackByListener.get(listener.id) ?? [],
			workContext,
		}
	})
}
