'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { trackServerEvent } from '@/lib/analytics-server'
import { requestOrigin } from '@/lib/http'
import {
	endListenerSession,
	returnPathAfterSignIn,
	startListenerSession,
} from '@/lib/listener-auth'
import {
	hashLoginCode,
	hashLoginToken,
	isLoginToken,
	normalizeLoginCode,
} from '@/lib/listener-session'
import { clientIp } from '@/lib/login-throttle'
import { safeReturnPath } from '@/lib/return-path'
import { parseSignInEmail, SIGN_IN_SENT, signInByIp } from '@/lib/signin'
import { claimSignInEmail, sendSignInLink } from '@/lib/signin-link'
import { consumeLoginCode, consumeLoginToken } from '@/lib/store/login-tokens'
import { findServedListenerByEmail } from '@/lib/store/listeners'
import { consumeDurableLimit } from '@/lib/store/rate-limit'

export type SignInResult = {
	status: 'idle' | 'saved' | 'error'
	message: string
	email?: string
}

export async function requestSignIn(
	_previous: SignInResult,
	form: FormData
): Promise<SignInResult> {
	const email = parseSignInEmail(form.get('email'))
	if (email === null) return { status: 'error', message: 'Enter a valid email address.' }
	const ip = await clientIp()
	if (signInByIp.blocked(ip) || (await consumeDurableLimit(`signin-ip:${ip}`, 10, 10 * 60_000))) {
		return { status: 'error', message: 'Too many attempts. Try again in ten minutes.' }
	}
	signInByIp.add(ip)
	if (!claimSignInEmail(email)) return { status: 'saved', message: SIGN_IN_SENT, email }
	if (await consumeDurableLimit(`signin-email:${email}`, 3, 10 * 60_000)) {
		return { status: 'saved', message: SIGN_IN_SENT, email }
	}
	const listener = await findServedListenerByEmail(email)
	if (listener?.email) {
		await sendSignInLink(
			{ id: listener.id, email: listener.email },
			requestOrigin(await headers()),
			form.get('next')
		)
	}
	await trackServerEvent('signin_requested', { source: 'signin_page' })
	return { status: 'saved', message: SIGN_IN_SENT, email }
}

export async function verifySignInCode(
	_previous: SignInResult,
	form: FormData
): Promise<SignInResult> {
	const email = parseSignInEmail(form.get('email'))
	const code = normalizeLoginCode(form.get('code'))
	if (email === null || code === null) {
		return {
			status: 'error',
			message: 'Enter the 6-digit code from your email.',
			email: email ?? undefined,
		}
	}
	const ip = await clientIp()
	if (
		(await consumeDurableLimit(`verify-code-ip:${ip}`, 20, 10 * 60_000)) ||
		(await consumeDurableLimit(`verify-code-email:${email}`, 8, 10 * 60_000))
	) {
		return {
			status: 'error',
			message: 'Too many code attempts. Request a new code in ten minutes.',
			email,
		}
	}
	const listener = await findServedListenerByEmail(email)
	if (!listener) {
		return { status: 'error', message: 'That code is invalid or expired.', email }
	}
	const ok = await consumeLoginCode(listener.id, hashLoginCode(listener.id, code))
	if (!ok) {
		return { status: 'error', message: 'That code is invalid or expired.', email }
	}
	await startListenerSession(listener.id)
	await trackServerEvent('signin_completed', { method: 'otp' })
	redirect(await returnPathAfterSignIn(form.get('next')))
}

function expiredSignInUrl(next: unknown): string {
	const safeNext = safeReturnPath(next)
	return safeNext
		? `/signin?error=expired&next=${encodeURIComponent(safeNext)}`
		: '/signin?error=expired'
}

export async function confirmSignIn(form: FormData): Promise<void> {
	const token = form.get('token')
	const next = form.get('next')
	if (typeof token !== 'string' || !isLoginToken(token)) redirect(expiredSignInUrl(next))
	const listenerId = await consumeLoginToken(hashLoginToken(token))
	if (listenerId === null) redirect(expiredSignInUrl(next))
	await startListenerSession(listenerId)
	redirect(await returnPathAfterSignIn(next))
}

export async function signOut(): Promise<void> {
	await endListenerSession()
	await trackServerEvent('signed_out', { scope: 'session' })
	redirect('/signin?signed_out=1')
}
