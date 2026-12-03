import type Stripe from 'stripe'
import { trackServerEvent } from '../analytics-server'
import { currentMailer } from '../email/resend-mailer'
import { subscriptionEndedEmail, welcomeEmail } from '../email/templates'
import { feedUrl, hashFeedToken, listenerPageUrl, newFeedToken } from '../feed-tokens'
import { interestsFromText } from '../interests'
import { describeNextEpisode, nextEpisode } from '../next-episode'
import { nameFromEmail } from '../signup'
import { parseStack } from '../stack-parser'
import {
	clearEndedEmailSent,
	listenerForSubscription,
	markEndedEmailSent,
	markSignupCompleted,
	needsEndedEmail,
	signupForSession,
	syncSubscription,
	upsertPaidListener,
} from '../store/billing'
import type { SubscriptionState } from '../store/billing'
import { SERVED_STATUSES } from '../served'
import { latestEpisodeDate } from '../store/episodes'
import { recordEvent } from '../store/events'
import { addFeedToken, revokeFeedToken } from '../store/feed-tokens'
import { PROJECT_METADATA, stripe } from './stripe'

export type EventOutcome = 'handled' | 'ignored'

const PAID = new Set<Stripe.Checkout.Session.PaymentStatus>(['paid', 'no_payment_required'])

function objectId(value: string | { id: string } | null | undefined): string | null {
	if (value === null || value === undefined) return null
	return typeof value === 'string' ? value : value.id
}

function fromUnix(seconds: number | null | undefined): Date | null {
	return seconds === null || seconds === undefined ? null : new Date(seconds * 1000)
}

export function subscriptionState(subscription: Stripe.Subscription): SubscriptionState {
	const periodEnd = fromUnix(subscription.items.data[0]?.current_period_end)
	const cancelAt =
		fromUnix(subscription.cancel_at) ?? (subscription.cancel_at_period_end ? periodEnd : null)
	const canceled = cancelAt !== null || subscription.status === 'canceled'
	return {
		subscriptionId: subscription.id,
		status: subscription.status,
		periodEnd,
		cancelAt,
		cancelRequestedAt: canceled ? fromUnix(subscription.canceled_at) : null,
	}
}

async function retrieveSubscription(id: string): Promise<SubscriptionState> {
	return subscriptionState(await stripe().subscriptions.retrieve(id))
}

async function completeCheckout(
	session: Stripe.Checkout.Session,
	origin: string,
	requestHeaders?: Headers
): Promise<EventOutcome> {
	if (session.metadata?.['project'] !== PROJECT_METADATA.project) return 'ignored'
	if (session.mode !== 'subscription' || !PAID.has(session.payment_status)) return 'ignored'
	const signup = await signupForSession(session.id)
	if (!signup) throw new Error(`Checkout session ${session.id} has no signup row`)
	if (signup.completed_at !== null) return 'handled'
	const customerId = objectId(session.customer)
	const subscriptionId = objectId(session.subscription)
	if (!customerId || !subscriptionId) {
		throw new Error(`Checkout session ${session.id} has no customer or subscription`)
	}
	const stack = parseStack(signup.stack_text)
	if (!stack.ok) throw new Error(`Signup ${signup.id} stack no longer parses: ${stack.error}`)
	const listener = await upsertPaidListener({
		signupId: signup.id,
		name: nameFromEmail(signup.email),
		email: signup.email,
		timezone: signup.timezone,
		interests: interestsFromText(signup.interests_text),
		replaceInterests: signup.interests_text.trim().length > 0,
		stack: stack.dependencies,
		days: signup.days,
		signupRef: signup.signup_ref,
		customerId,
		subscription: await retrieveSubscription(subscriptionId),
	})
	await clearEndedEmailSent(listener.id)
	await stripe().customers.update(customerId, { metadata: { ...PROJECT_METADATA } })
	const token = newFeedToken()
	const now = new Date()
	const first = nextEpisode(
		now,
		listener.timezone,
		listener.days,
		await latestEpisodeDate(listener.id)
	)
	const tokenId = await addFeedToken(listener.id, 'Welcome email', hashFeedToken(token))
	try {
		await currentMailer().send(
			welcomeEmail({
				to: signup.email,
				feedUrl: feedUrl(origin, token),
				pageUrl: listenerPageUrl(origin, token),
				firstEpisode: describeNextEpisode(now, first, listener.timezone),
			})
		)
	} catch (error) {
		await revokeFeedToken(tokenId)
		throw error
	}
	await markSignupCompleted(signup.id)
	await trackServerEvent(
		'subscription_paid',
		{
			returning_customer: session.metadata?.['returning'] === 'true',
			days_count: signup.days.length,
			has_stack: stack.dependencies.length > 0,
		},
		requestHeaders
	)
	return 'handled'
}

async function refreshSubscription(
	subscriptionId: string,
	requestHeaders?: Headers
): Promise<EventOutcome> {
	if ((await listenerForSubscription(subscriptionId)) === null) return 'ignored'
	const change = await syncSubscription(await retrieveSubscription(subscriptionId))
	if (!change) return 'ignored'
	const served = (SERVED_STATUSES as readonly string[]).includes(change.status)
	if (served) {
		await clearEndedEmailSent(change.listenerId)
		return 'handled'
	}
	if (change.serviceEnded) {
		await recordEvent('cancel')
		await trackServerEvent('subscription_ended', requestHeaders)
	}
	const shouldEmail =
		change.email !== null &&
		!change.comped &&
		(change.serviceEnded || (await needsEndedEmail(change.listenerId)))
	if (shouldEmail && change.email) {
		await currentMailer().send(subscriptionEndedEmail({ to: change.email }))
		await markEndedEmailSent(change.listenerId)
	}
	return 'handled'
}

function invoiceSubscription(invoice: Stripe.Invoice): string | null {
	return objectId(invoice.parent?.subscription_details?.subscription)
}

export async function handleStripeEvent(
	event: Stripe.Event,
	origin: string,
	requestHeaders?: Headers
): Promise<EventOutcome> {
	switch (event.type) {
		case 'checkout.session.completed':
		case 'checkout.session.async_payment_succeeded':
			return completeCheckout(event.data.object, origin, requestHeaders)
		case 'customer.subscription.created':
		case 'customer.subscription.updated':
		case 'customer.subscription.deleted':
			return refreshSubscription(event.data.object.id, requestHeaders)
		case 'invoice.paid': {
			const subscriptionId = invoiceSubscription(event.data.object)
			return subscriptionId === null
				? 'ignored'
				: refreshSubscription(subscriptionId, requestHeaders)
		}
		default:
			return 'ignored'
	}
}
