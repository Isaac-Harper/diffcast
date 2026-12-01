import { currentMailer } from '@/lib/email/resend-mailer'
import { overdueEpisodesAlertEmail } from '@/lib/email/templates'
import { selectDue } from '@/lib/due'
import { checkJobRequest } from '@/lib/job-auth'
import { CONTACT_EMAIL } from '@/lib/site'
import { existingEpisodeKeys } from '@/lib/store/episodes'
import { listServedListeners } from '@/lib/store/listeners'
import { purgeExpiredRecords } from '@/lib/store/maintenance'
import { localTime } from '@/lib/time'

export const maxDuration = 30

export async function POST(request: Request): Promise<Response> {
	const denied = await checkJobRequest(request)
	if (denied) return denied

	const now = new Date()
	const purged = await purgeExpiredRecords()

	const listeners = await listServedListeners()
	const lateCandidates = selectDue(listeners, now, () => false).filter(({ listener }) => {
		const local = localTime(now, listener.timezone)
		return local.hour === 5 && local.minute >= 30
	})
	const existing = await existingEpisodeKeys(
		lateCandidates.map(({ listener, date }) => ({ listenerId: listener.id, date }))
	)
	const overdue = lateCandidates
		.filter(({ listener, date }) => !existing.has(`${listener.id}:${date}`))
		.map(({ listener, date }) => ({
			listenerId: listener.id,
			date,
			timezone: listener.timezone,
		}))

	let alerted = false
	if (overdue.length > 0 && process.env['RESEND_API_KEY']) {
		const to = process.env['DIFFCAST_ALERT_EMAIL'] ?? CONTACT_EMAIL
		try {
			await currentMailer().send(overdueEpisodesAlertEmail({ to, overdue }))
			alerted = true
		} catch (error) {
			console.error('overdue alert email failed', error)
		}
	}

	return Response.json({ purged, overdueCount: overdue.length, alerted })
}
