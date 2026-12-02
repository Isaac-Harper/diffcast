'use server'

import { refresh } from 'next/cache'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { trackServerEvent } from '@/lib/analytics-server'
import { portalConfigurationId, stripe } from '@/lib/billing/stripe'
import { subscriptionState } from '@/lib/billing/webhook'
import { feedUrl, hashFeedToken, listenerPageUrl, newFeedToken } from '@/lib/feed-tokens'
import type { FormResult } from '@/lib/form-result'
import {
	parseDaysForm,
	parseFeedbackForm,
	parseProductFeedbackForm,
	parseProfileForm,
	wholeId,
} from '@/lib/forms'
import { requestOrigin } from '@/lib/http'
import { parseInterestsEditor } from '@/lib/interests-form'
import { endAllSessions, endOtherSessions, requireListener } from '@/lib/listener-auth'
import { clientIp } from '@/lib/login-throttle'
import { FEEDBACK_LIMITED, saveEpisodeFeedback, sendProductFeedback } from '@/lib/send-feedback'
import { isServed } from '@/lib/served'
import { syncSubscription } from '@/lib/store/billing'
import { listenerOwnsEpisode } from '@/lib/store/episodes'
import { addFeedToken, revokeListenerFeedTokens } from '@/lib/store/feed-tokens'
import { saveInterests } from '@/lib/store/interests'
import { getListener, setListenerDays, setListenerProfile } from '@/lib/store/listeners'
import { revokeListenerGrant } from '@/lib/store/oauth'
import { deletePasskey } from '@/lib/store/passkeys'

export type FeedLinkResult =
	{ status: 'idle' } | { status: 'issued'; feedUrl: string; pageUrl: string; revoked: boolean }

export async function saveAccountInterests(
	_previous: FormResult,
	form: FormData
): Promise<FormResult> {
	const listenerId = await requireListener()
	const parsed = parseInterestsEditor(form)
	if (!parsed.ok) return { status: 'error', message: parsed.error }
	await saveInterests(listenerId, parsed.input)
	await trackServerEvent('interests_saved', {
		surface: 'account',
		count: parsed.input.length,
		active_count: parsed.input.filter((item) => item.active).length,
	})
	refresh()
	return { status: 'saved', message: 'Interests saved. They shape your next episode.' }
}

export async function saveAccountDays(_previous: FormResult, form: FormData): Promise<FormResult> {
	const listenerId = await requireListener()
	const parsed = parseDaysForm(form)
	if (!parsed.ok) return { status: 'error', message: parsed.error }
	await setListenerDays(listenerId, parsed.input)
	await trackServerEvent('days_saved', { surface: 'account', count: parsed.input.length })
	refresh()
	return { status: 'saved', message: 'Days saved.' }
}

export async function saveAccountProfile(
	_previous: FormResult,
	form: FormData
): Promise<FormResult> {
	const listenerId = await requireListener()
	const parsed = parseProfileForm(form)
	if (!parsed.ok) return { status: 'error', message: parsed.error }
	await setListenerProfile(listenerId, parsed.input)
	await trackServerEvent('profile_saved', {
		has_stack: parsed.input.stack.length > 0,
		has_focus: parsed.input.focus.trim().length > 0,
	})
	refresh()
	return { status: 'saved', message: 'Saved.' }
}

export async function submitAccountFeedback(
	_previous: FormResult,
	form: FormData
): Promise<FormResult> {
	const listenerId = await requireListener()
	const episodeId = wholeId(form.get('episodeId'))
	if (episodeId === null || !(await listenerOwnsEpisode(listenerId, episodeId))) {
		return { status: 'error', message: 'Unknown episode.' }
	}
	const parsed = parseFeedbackForm(form)
	if (!parsed.ok) return { status: 'error', message: parsed.error }
	await saveEpisodeFeedback(listenerId, episodeId, parsed.input, 'web')
	await trackServerEvent('episode_feedback_saved', {
		surface: 'account',
		listened: parsed.input.listened,
		useful: parsed.input.useful ?? 'unset',
		has_note: parsed.input.note.trim().length > 0,
	})
	refresh()
	return { status: 'saved', message: 'Thanks, saved.' }
}

export async function sendAccountFeedback(
	_previous: FormResult,
	form: FormData
): Promise<FormResult> {
	const listenerId = await requireListener()
	const parsed = parseProductFeedbackForm(form)
	if (!parsed.ok) return { status: 'error', message: parsed.error }
	const outcome = await sendProductFeedback({
		listenerId,
		ip: await clientIp(),
		source: 'web',
		page: '/account',
		...parsed.input,
	})
	if (outcome === 'limited') return { status: 'error', message: FEEDBACK_LIMITED }
	await trackServerEvent('product_feedback_sent', {
		surface: 'account',
		kind: parsed.input.kind,
	})
	return { status: 'saved', message: 'Thanks, sent.' }
}

export async function signOutEverywhere(): Promise<void> {
	await endAllSessions(await requireListener())
	await trackServerEvent('signed_out', { scope: 'everywhere' })
	redirect('/signin?signed_out=everywhere')
}

export async function disconnectAgent(form: FormData): Promise<void> {
	const listenerId = await requireListener()
	const grantId = wholeId(form.get('grantId'))
	if (grantId === null) throw new Error('Disconnect posted without a grant id')
	if (!(await revokeListenerGrant(listenerId, grantId))) {
		throw new Error(`Grant ${grantId} does not belong to listener ${listenerId}`)
	}
	await trackServerEvent('agent_disconnected')
	refresh()
}

export async function removePasskey(form: FormData): Promise<void> {
	const listenerId = await requireListener()
	const passkeyId = wholeId(form.get('passkeyId'))
	if (passkeyId === null) throw new Error('Remove passkey posted without a passkey id')
	if (!(await deletePasskey(listenerId, passkeyId))) {
		throw new Error(`Passkey ${passkeyId} does not belong to listener ${listenerId}`)
	}
	await trackServerEvent('passkey_removed')
	refresh()
}

export async function openBillingPortal(): Promise<void> {
	const listenerId = await requireListener()
	const listener = await getListener(listenerId)
	if (!listener?.stripe_customer_id)
		throw new Error(`Listener ${listenerId} has no Stripe customer`)
	const portal = await stripe().billingPortal.sessions.create({
		customer: listener.stripe_customer_id,
		configuration: portalConfigurationId(),
		return_url: `${requestOrigin(await headers())}/account`,
	})
	await trackServerEvent('billing_portal_opened')
	redirect(portal.url)
}

export async function cancelSubscription(): Promise<void> {
	const listenerId = await requireListener()
	const listener = await getListener(listenerId)
	if (!listener?.stripe_subscription_id || listener.comped || !isServed(listener)) {
		throw new Error(`Listener ${listenerId} has no subscription to cancel`)
	}
	if (listener.cancel_at === null) {
		const subscription = await stripe().subscriptions.update(listener.stripe_subscription_id, {
			cancel_at_period_end: true,
		})
		await syncSubscription(subscriptionState(subscription))
		await trackServerEvent('subscription_canceled', { source: 'account' })
	}
	refresh()
}

export async function issueAccountFeedLink(
	_previous: FeedLinkResult,
	form: FormData
): Promise<FeedLinkResult> {
	const listenerId = await requireListener()
	const revoke = form.get('revokeOld') === 'on'
	if (revoke) {
		await revokeListenerFeedTokens(listenerId)
		await endOtherSessions(listenerId)
	}
	const token = newFeedToken()
	await addFeedToken(listenerId, 'Account', hashFeedToken(token))
	await trackServerEvent('feed_link_reissued', { revoked_old: revoke })
	const origin = requestOrigin(await headers())
	return {
		status: 'issued',
		feedUrl: feedUrl(origin, token),
		pageUrl: listenerPageUrl(origin, token),
		revoked: revoke,
	}
}
