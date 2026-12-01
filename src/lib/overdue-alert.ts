import { currentMailer } from './email/resend-mailer'
import { overdueEpisodesAlertEmail } from './email/templates'
import { overdueCandidates } from './overdue'
import { CONTACT_EMAIL } from './site'
import { existingEpisodeKeys, listenersAwaitingFirstEpisode } from './store/episodes'
import { listServedListeners } from './store/listeners'
import { consumeDurableLimit } from './store/rate-limit'

const ALERT_ONCE_WINDOW_MS = 2 * 24 * 60 * 60 * 1000

export function overdueAlertKey(listenerId: number, date: string): string {
	return `overdue-alert:${listenerId}:${date}`
}

export async function alertOverdueEpisodes(
	now: Date
): Promise<{ overdueCount: number; alertedCount: number }> {
	const listeners = await listServedListeners()
	const waiting = await listenersAwaitingFirstEpisode(listeners.map((listener) => listener.id))
	const candidates = overdueCandidates(
		listeners,
		now,
		(listenerId) => waiting.get(listenerId) ?? null
	)
	const existing = await existingEpisodeKeys(
		candidates.map(({ listenerId, date }) => ({ listenerId, date }))
	)
	const overdue = candidates.filter(
		({ listenerId, date }) => !existing.has(`${listenerId}:${date}`)
	)
	if (overdue.length === 0 || !process.env['RESEND_API_KEY']) {
		return { overdueCount: overdue.length, alertedCount: 0 }
	}

	const alreadyAlerted = await Promise.all(
		overdue.map(({ listenerId, date }) =>
			consumeDurableLimit(overdueAlertKey(listenerId, date), 1, ALERT_ONCE_WINDOW_MS)
		)
	)
	const fresh = overdue.filter((_, index) => !alreadyAlerted[index])
	if (fresh.length === 0) return { overdueCount: overdue.length, alertedCount: 0 }

	const to = process.env['DIFFCAST_ALERT_EMAIL'] ?? CONTACT_EMAIL
	try {
		await currentMailer().send(overdueEpisodesAlertEmail({ to, overdue: fresh }))
	} catch (error) {
		console.error('overdue alert email failed', error)
		return { overdueCount: overdue.length, alertedCount: 0 }
	}
	return { overdueCount: overdue.length, alertedCount: fresh.length }
}
