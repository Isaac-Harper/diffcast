import type { Listened, Useful } from './episode-types'
import type { EmailMessage } from './email/mailer'
import { currentMailer } from './email/resend-mailer'
import { episodeNoteAlertEmail, productFeedbackAlertEmail } from './email/templates'
import { FEEDBACK_PER_HOUR } from './product-feedback'
import type { FeedbackKind, FeedbackSource } from './product-feedback'
import { CONTACT_EMAIL } from './site'
import { addFeedback, feedbackForEpisode } from './store/feedback'
import { getListener } from './store/listeners'
import { addProductFeedback } from './store/product-feedback'
import { consumeDurableLimit } from './store/rate-limit'

const HOUR_MS = 60 * 60 * 1000

export const FEEDBACK_LIMITED = 'Too many messages. Try again in an hour.'

async function emailOwner(build: (to: string) => EmailMessage): Promise<void> {
	if (!process.env['RESEND_API_KEY']) return
	const to = process.env['DIFFCAST_ALERT_EMAIL'] ?? CONTACT_EMAIL
	try {
		await currentMailer().send(build(to))
	} catch (error) {
		console.error('feedback email to the owner failed', error)
	}
}

async function listenerEmail(listenerId: number): Promise<string | null> {
	return (await getListener(listenerId))?.email ?? null
}

async function overLimit(listenerId: number, ip: string | null): Promise<boolean> {
	const byListener = await consumeDurableLimit(
		`feedback:listener:${listenerId}`,
		FEEDBACK_PER_HOUR,
		HOUR_MS
	)
	const byIp =
		ip !== null && (await consumeDurableLimit(`feedback:ip:${ip}`, FEEDBACK_PER_HOUR, HOUR_MS))
	return byListener || byIp
}

export interface ProductFeedback {
	listenerId: number
	ip: string | null
	source: FeedbackSource
	kind: FeedbackKind
	message: string
	page: string | null
	episode?: { id: number; date: string; useful: Useful | null }
}

export async function sendProductFeedback(input: ProductFeedback): Promise<'saved' | 'limited'> {
	if (await overLimit(input.listenerId, input.ip)) return 'limited'
	await addProductFeedback({
		listenerId: input.listenerId,
		source: input.source,
		kind: input.kind,
		message: input.message,
		page: input.page,
	})
	if (input.episode) {
		const [previous] = await feedbackForEpisode(input.episode.id)
		await addFeedback(input.episode.id, {
			listened: previous?.listened ?? 'yes',
			useful: input.episode.useful ?? previous?.useful ?? null,
			note: input.message,
		})
	}
	const email = await listenerEmail(input.listenerId)
	await emailOwner((to) =>
		productFeedbackAlertEmail({
			to,
			listenerId: input.listenerId,
			listenerEmail: email,
			source: input.source,
			kind: input.kind,
			page: input.page,
			message: input.message,
			episode: input.episode ?? null,
		})
	)
	return 'saved'
}

export async function saveEpisodeFeedback(
	listenerId: number,
	episodeId: number,
	input: { listened: Listened; useful: Useful | null; note: string },
	source: FeedbackSource
): Promise<void> {
	await addFeedback(episodeId, input)
	if (!input.note) return
	if (
		await consumeDurableLimit(`feedback-note:listener:${listenerId}`, FEEDBACK_PER_HOUR, HOUR_MS)
	) {
		return
	}
	const email = await listenerEmail(listenerId)
	await emailOwner((to) =>
		episodeNoteAlertEmail({
			to,
			listenerId,
			listenerEmail: email,
			source,
			episodeId,
			listened: input.listened,
			useful: input.useful,
			note: input.note,
		})
	)
}
