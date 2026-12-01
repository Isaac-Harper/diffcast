'use server'

import { refresh } from 'next/cache'
import { headers } from 'next/headers'
import { feedAccess } from '@/lib/feed-access'
import type { MissStatus } from '@/lib/feed-access'
import { requestOrigin } from '@/lib/http'
import { SIGN_IN_SENT, signInByIp } from '@/lib/signin'
import { claimSignInEmail, sendSignInLink } from '@/lib/signin-link'
import { parseInterestsEditor } from '@/lib/interests-form'
import {
	parseDaysForm,
	parseFeedbackForm,
	parseProductFeedbackForm,
	text,
	wholeId,
} from '@/lib/forms'
import type { FormResult } from '@/lib/form-result'
import { clientIp } from '@/lib/login-throttle'
import { listenerOwnsEpisode } from '@/lib/store/episodes'
import { FEEDBACK_LIMITED, saveEpisodeFeedback, sendProductFeedback } from '@/lib/send-feedback'
import { saveInterests } from '@/lib/store/interests'
import { getListener, setListenerDays } from '@/lib/store/listeners'

function denied(status: MissStatus): FormResult {
	return {
		status: 'error',
		message:
			status === 429 ? 'Too many attempts. Try again later.' : 'This link is no longer valid.',
	}
}

export async function submitFeedback(_previous: FormResult, form: FormData): Promise<FormResult> {
	const access = await feedAccess(await clientIp(), text(form, 'token', 64))
	if (typeof access === 'number') return denied(access)
	const episodeId = wholeId(form.get('episodeId'))
	if (episodeId === null || !(await listenerOwnsEpisode(access.listenerId, episodeId))) {
		return { status: 'error', message: 'Unknown episode.' }
	}
	const parsed = parseFeedbackForm(form)
	if (!parsed.ok) return { status: 'error', message: parsed.error }
	await saveEpisodeFeedback(access.listenerId, episodeId, parsed.input, 'web')
	refresh()
	return { status: 'saved', message: 'Thanks, saved.' }
}

export async function sendMyFeedback(_previous: FormResult, form: FormData): Promise<FormResult> {
	const ip = await clientIp()
	const access = await feedAccess(ip, text(form, 'token', 64))
	if (typeof access === 'number') return denied(access)
	const parsed = parseProductFeedbackForm(form)
	if (!parsed.ok) return { status: 'error', message: parsed.error }
	const outcome = await sendProductFeedback({
		listenerId: access.listenerId,
		ip,
		source: 'web',
		page: '/l/[token]',
		...parsed.input,
	})
	if (outcome === 'limited') return { status: 'error', message: FEEDBACK_LIMITED }
	return { status: 'saved', message: 'Thanks, sent.' }
}

export async function saveMyInterests(_previous: FormResult, form: FormData): Promise<FormResult> {
	const access = await feedAccess(await clientIp(), text(form, 'token', 64))
	if (typeof access === 'number') return denied(access)
	const parsed = parseInterestsEditor(form)
	if (!parsed.ok) return { status: 'error', message: parsed.error }
	await saveInterests(access.listenerId, parsed.input)
	refresh()
	return { status: 'saved', message: 'Interests saved. They shape your next episode.' }
}

export async function emailMySignInLink(
	_previous: FormResult,
	form: FormData
): Promise<FormResult> {
	const ip = await clientIp()
	const access = await feedAccess(ip, text(form, 'token', 64))
	if (typeof access === 'number') return denied(access)
	if (signInByIp.blocked(ip)) {
		return { status: 'error', message: 'Too many attempts. Try again in ten minutes.' }
	}
	signInByIp.add(ip)
	const listener = await getListener(access.listenerId)
	if (listener?.email && claimSignInEmail(listener.email)) {
		await sendSignInLink(
			{ id: listener.id, email: listener.email },
			requestOrigin(await headers()),
			null
		)
	}
	return { status: 'saved', message: SIGN_IN_SENT }
}

export async function saveMyDays(_previous: FormResult, form: FormData): Promise<FormResult> {
	const access = await feedAccess(await clientIp(), text(form, 'token', 64))
	if (typeof access === 'number') return denied(access)
	const parsed = parseDaysForm(form)
	if (!parsed.ok) return { status: 'error', message: parsed.error }
	await setListenerDays(access.listenerId, parsed.input)
	refresh()
	return { status: 'saved', message: 'Days saved.' }
}
