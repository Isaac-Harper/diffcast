'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { trackServerEvent } from '@/lib/analytics-server'
import { PROJECT_METADATA, priceId, stripe } from '@/lib/billing/stripe'
import { requestOrigin } from '@/lib/http'
import { clientIp } from '@/lib/login-throttle'
import { parseSignupForm, signupAttempts } from '@/lib/signup'
import { attachCheckoutSession, createSignup, returningCustomer } from '@/lib/store/billing'
import { recordEvent } from '@/lib/store/events'
import { findServedListenerByEmail } from '@/lib/store/listeners'
import { consumeDurableLimit } from '@/lib/store/rate-limit'

export type StartResult = { status: 'idle' | 'error' | 'existing'; message: string }

const INTEGRATION_IDENTIFIER = 'diffcast_start_qkvmrtzw'

export async function startCheckout(_previous: StartResult, form: FormData): Promise<StartResult> {
	const honeypot = form.get('website')
	if (typeof honeypot === 'string' && honeypot !== '') {
		return { status: 'error', message: 'Check the form and try again.' }
	}
	const ip = await clientIp()
	if (signupAttempts.blocked(ip)) {
		await trackServerEvent('signup_blocked', { reason: 'rate_limited' })
		return { status: 'error', message: 'Too many attempts. Try again in ten minutes.' }
	}
	const parsed = parseSignupForm(form)
	if (!parsed.ok) {
		await trackServerEvent('signup_blocked', { reason: 'validation' })
		return { status: 'error', message: parsed.error }
	}
	signupAttempts.add(ip)
	if (await consumeDurableLimit(`signup:${ip}`, 5, 10 * 60_000)) {
		await trackServerEvent('signup_blocked', { reason: 'rate_limited' })
		return { status: 'error', message: 'Too many attempts. Try again in ten minutes.' }
	}
	const input = parsed.input
	if (await findServedListenerByEmail(input.email)) {
		await trackServerEvent('signup_blocked', { reason: 'existing_subscriber' })
		return {
			status: 'existing',
			message: 'That email already has a Diffcast subscription. Sign in to manage it.',
		}
	}
	const signupId = await createSignup(input)
	const customer = await returningCustomer(input.email)
	const isReturning = customer !== null
	await recordEvent('signup_start')
	await trackServerEvent('signup_started', {
		days_count: input.days.length,
		has_interests: input.interestsText.trim().length > 0,
		has_stack: input.stackText.trim().length > 0,
		returning_customer: isReturning,
	})
	const origin = requestOrigin(await headers())
	const cancelRef = input.signupRef === null ? '' : `&ref=${input.signupRef}`
	const session = await stripe().checkout.sessions.create({
		mode: 'subscription',
		line_items: [{ price: priceId(), quantity: 1 }],
		...(customer ? { customer } : { customer_email: input.email }),
		client_reference_id: String(signupId),
		metadata: {
			...PROJECT_METADATA,
			signup_id: String(signupId),
			returning: isReturning ? 'true' : 'false',
		},
		subscription_data: { metadata: { ...PROJECT_METADATA } },
		allow_promotion_codes: true,
		custom_text: { submit: { message: 'Cancel any time. Full refund within 7 days.' } },
		integration_identifier: INTEGRATION_IDENTIFIER,
		success_url: `${origin}/welcome?session_id={CHECKOUT_SESSION_ID}`,
		cancel_url: `${origin}/start?canceled=1${cancelRef}`,
	})
	await attachCheckoutSession(signupId, session.id)
	await recordEvent('checkout_start')
	await trackServerEvent('checkout_started', { returning_customer: isReturning })
	if (!session.url) throw new Error(`Checkout session ${session.id} has no URL`)
	redirect(session.url)
}
