import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeMailer } from '@/lib/email/fake-mailer'
import {
	hashLoginCode,
	hashLoginToken,
	LISTENER_COOKIE,
	listenerSigningKey,
	signListenerSession,
} from '@/lib/listener-session'
import { signInByEmail, signInByIp, SIGN_IN_SENT } from '@/lib/signin'
import { signupAttempts } from '@/lib/signup'
import {
	cancelSubscription,
	issueAccountFeedLink,
	removePasskey,
	saveAccountDays,
	sendAccountFeedback,
	signOutEverywhere,
	submitAccountFeedback,
} from './account/actions'
import { confirmSignIn, requestSignIn, verifySignInCode } from './signin/actions'
import { startCheckout } from './start/actions'

const SECRET = 's'.repeat(40)

const state = vi.hoisted(() => ({
	cookie: undefined as string | undefined,
	setCookies: [] as { name: string; value: string }[],
	ip: '192.0.2.70',
	served: new Map<string, { id: number; email: string }>(),
	loginTokens: new Map<string, { listenerId: number; used: boolean; codeHash?: string }>(),
	removedPasskeys: [] as { listenerId: number; passkeyId: number }[],
	signups: [] as unknown[],
	recorded: [] as string[],
	sessions: [] as Record<string, unknown>[],
	days: [] as { listenerId: number; days: number[] }[],
	tokens: [] as { listenerId: number; label: string }[],
	revoked: [] as number[],
	epochs: new Map<number, number>(),
	account: null as Record<string, unknown> | null,
	subscriptionUpdates: [] as { id: string; params: Record<string, unknown> }[],
	synced: [] as Record<string, unknown>[],
	mailer: null as unknown as FakeMailer,
	episodeFeedback: [] as { episodeId: number; input: unknown }[],
	productFeedback: [] as unknown[],
}))

vi.mock('@/lib/db', () => ({
	sql: () => {
		throw new Error('The database must not be used in this test')
	},
}))
vi.mock('next/cache', () => ({ refresh: () => undefined }))
vi.mock('next/headers', () => ({
	headers: async () =>
		new Headers({ 'x-forwarded-for': state.ip, host: 'diffcast.fm', 'x-forwarded-proto': 'https' }),
	cookies: async () => ({
		get: (name: string) =>
			name === LISTENER_COOKIE && state.cookie ? { name, value: state.cookie } : undefined,
		set: (name: string, value: string) => {
			state.setCookies.push({ name, value })
			if (name === LISTENER_COOKIE) state.cookie = value
		},
		delete: (name: string) => {
			if (name === LISTENER_COOKIE) state.cookie = undefined
		},
	}),
}))
vi.mock('@/lib/email/resend-mailer', () => ({ currentMailer: () => state.mailer }))
vi.mock('@/lib/billing/stripe', async (importOriginal) => ({
	...(await importOriginal<typeof import('@/lib/billing/stripe')>()),
	priceId: () => 'price_standard',
	stripe: () => ({
		checkout: {
			sessions: {
				create: async (params: Record<string, unknown>) => {
					state.sessions.push(params)
					return { id: 'cs_test_new', url: 'https://checkout.stripe.com/c/pay/cs_test_new' }
				},
			},
		},
		subscriptions: {
			update: async (id: string, params: Record<string, unknown>) => {
				state.subscriptionUpdates.push({ id, params })
				return {
					id,
					status: 'active',
					items: { data: [{ current_period_end: 1_800_000_000 }] },
					cancel_at: 1_800_000_000,
					cancel_at_period_end: true,
					canceled_at: 1_790_000_000,
				}
			},
		},
	}),
}))
vi.mock('@/lib/store/listeners', () => ({
	getListener: async (listenerId: number) =>
		listenerId === 5 && state.account ? { id: 5, ...state.account } : null,
	findServedListenerByEmail: async (email: string) => state.served.get(email.toLowerCase()) ?? null,
	setListenerDays: async (listenerId: number, days: number[]) => {
		state.days.push({ listenerId, days })
	},
	sessionEpoch: async (listenerId: number) => state.epochs.get(listenerId) ?? null,
	bumpSessionEpoch: async (listenerId: number) => {
		const next = (state.epochs.get(listenerId) ?? 0) + 1
		state.epochs.set(listenerId, next)
		return next
	},
}))
vi.mock('@/lib/store/billing', () => ({
	createSignup: async (input: unknown) => {
		state.signups.push(input)
		return 7
	},
	returningCustomer: async () => null,
	attachCheckoutSession: async () => undefined,
	syncSubscription: async (input: Record<string, unknown>) => {
		state.synced.push(input)
		return null
	},
}))
vi.mock('@/lib/store/events', () => ({
	recordEvent: async (kind: string) => {
		state.recorded.push(kind)
	},
}))
vi.mock('@/lib/store/rate-limit', () => ({
	consumeDurableLimit: async () => false,
}))
vi.mock('@/lib/store/episodes', () => ({
	listenerOwnsEpisode: async (listenerId: number, episodeId: number) =>
		listenerId === 5 && episodeId === 50,
}))
vi.mock('@/lib/store/feedback', () => ({
	addFeedback: async (episodeId: number, input: unknown) => {
		state.episodeFeedback.push({ episodeId, input })
	},
}))
vi.mock('@/lib/store/product-feedback', () => ({
	addProductFeedback: async (input: unknown) => {
		state.productFeedback.push(input)
		return 1
	},
}))
vi.mock('@/lib/store/login-tokens', () => ({
	addLoginToken: async (listenerId: number, hash: string, _ttlMs?: number, codeHash?: string) => {
		state.loginTokens.set(hash, { listenerId, used: false, codeHash })
	},
	consumeLoginToken: async (hash: string) => {
		const entry = state.loginTokens.get(hash)
		if (!entry || entry.used) return null
		entry.used = true
		return entry.listenerId
	},
	consumeLoginCode: async (listenerId: number, codeHash: string) => {
		for (const entry of state.loginTokens.values()) {
			if (entry.listenerId === listenerId && !entry.used && entry.codeHash === codeHash) {
				entry.used = true
				return true
			}
		}
		return false
	},
}))
vi.mock('@/lib/store/passkeys', () => ({
	deletePasskey: async (listenerId: number, passkeyId: number) => {
		if (listenerId !== 5 || passkeyId !== 11) return false
		state.removedPasskeys.push({ listenerId, passkeyId })
		return true
	},
}))
vi.mock('@/lib/store/feed-tokens', () => ({
	addFeedToken: async (listenerId: number, label: string) => {
		state.tokens.push({ listenerId, label })
	},
	revokeListenerFeedTokens: async (listenerId: number) => {
		state.revoked.push(listenerId)
	},
}))

function form(values: Record<string, string | string[]>): FormData {
	const data = new FormData()
	for (const [key, value] of Object.entries(values)) {
		for (const entry of Array.isArray(value) ? value : [value]) data.append(key, entry)
	}
	return data
}

const IDLE = { status: 'idle' as const, message: '' }

beforeEach(() => {
	vi.stubEnv('DIFFCAST_SESSION_SECRET', SECRET)
	state.cookie = undefined
	state.setCookies = []
	state.ip = '192.0.2.70'
	state.served = new Map([['ana@example.com', { id: 5, email: 'ana@example.com' }]])
	state.loginTokens = new Map()
	state.removedPasskeys = []
	state.signups = []
	state.sessions = []
	state.days = []
	state.tokens = []
	state.revoked = []
	state.epochs = new Map([[5, 2]])
	state.account = {
		active: true,
		comped: false,
		subscription_status: 'active',
		stripe_subscription_id: 'sub_five',
		cancel_at: null,
	}
	state.subscriptionUpdates = []
	state.synced = []
	state.mailer = new FakeMailer()
	state.recorded = []
	state.episodeFeedback = []
	state.productFeedback = []
	signupAttempts.clear()
	signInByIp.clear()
	signInByEmail.clear()
})

describe('start checkout', () => {
	const valid = { email: 'new@example.com', timezone: 'America/Chicago', days: ['1', '2'] }

	it('saves the signup and redirects to a subscription checkout tagged for diffcast', async () => {
		await expect(startCheckout(IDLE, form(valid))).rejects.toMatchObject({
			digest: expect.stringMatching(/^NEXT_REDIRECT;.*checkout\.stripe\.com/),
		})
		expect(state.signups).toHaveLength(1)
		expect(state.sessions).toEqual([
			expect.objectContaining({
				mode: 'subscription',
				line_items: [{ price: 'price_standard', quantity: 1 }],
				customer_email: 'new@example.com',
				client_reference_id: '7',
				metadata: { project: 'diffcast', signup_id: '7', returning: 'false' },
				subscription_data: { metadata: { project: 'diffcast' } },
				allow_promotion_codes: true,
				success_url: 'https://diffcast.fm/welcome?session_id={CHECKOUT_SESSION_ID}',
				cancel_url: 'https://diffcast.fm/start?canceled=1',
			}),
		])
		expect(state.sessions[0]).not.toHaveProperty('payment_method_types')
		expect(state.recorded).toEqual(['signup_start', 'checkout_start'])
	})

	it('stores a valid ref with the signup and the cancel url, and ignores any other value', async () => {
		const refs = ['cold-dec', 'Cold-Dec', 'a b', 'x'.repeat(41), '', 'share-2026']
		for (const ref of refs) {
			signupAttempts.clear()
			await expect(startCheckout(IDLE, form({ ...valid, ref }))).rejects.toMatchObject({
				digest: expect.stringMatching(/^NEXT_REDIRECT;/),
			})
		}
		await expect(startCheckout(IDLE, form(valid))).rejects.toMatchObject({
			digest: expect.stringMatching(/^NEXT_REDIRECT;/),
		})
		expect(state.signups.map((signup) => (signup as { signupRef: unknown }).signupRef)).toEqual([
			'cold-dec',
			null,
			null,
			null,
			null,
			'share-2026',
			null,
		])
		const plain = 'https://diffcast.fm/start?canceled=1'
		expect(state.sessions.map((session) => session['cancel_url'])).toEqual([
			`${plain}&ref=cold-dec`,
			plain,
			plain,
			plain,
			plain,
			`${plain}&ref=share-2026`,
			plain,
		])
	})

	it('sends an existing subscriber to sign in instead of a second checkout', async () => {
		const result = await startCheckout(IDLE, form({ ...valid, email: 'ANA@example.com' }))
		expect(result.status).toBe('existing')
		expect(state.sessions).toEqual([])
		expect(state.signups).toEqual([])
		expect(state.recorded).toEqual([])
	})

	it('rejects bad input and throttles by IP', async () => {
		expect((await startCheckout(IDLE, form({ ...valid, timezone: 'Nope' }))).status).toBe('error')
		for (let index = 0; index < 5; index += 1) signupAttempts.add(state.ip)
		expect(await startCheckout(IDLE, form(valid))).toEqual({
			status: 'error',
			message: 'Too many attempts. Try again in ten minutes.',
		})
		expect(state.sessions).toEqual([])
	})
})

describe('sign in', () => {
	it('emails a one time link and 6-digit code to a served listener and gives everyone the same answer', async () => {
		const known = await requestSignIn(IDLE, form({ email: 'Ana@Example.com' }))
		const unknown = await requestSignIn(IDLE, form({ email: 'nobody@example.com' }))
		expect(known).toEqual({ status: 'saved', message: SIGN_IN_SENT, email: 'ana@example.com' })
		expect(unknown).toEqual({
			status: 'saved',
			message: SIGN_IN_SENT,
			email: 'nobody@example.com',
		})
		expect(state.mailer.sent).toHaveLength(1)
		const link = /token=([0-9a-f]{64})/.exec(state.mailer.sent[0]?.text ?? '')?.[1]
		const code = /^(\d{6}) is your Diffcast sign in code$/.exec(
			state.mailer.sent[0]?.subject ?? ''
		)?.[1]
		if (!link || !code) throw new Error('missing link or code')
		expect(state.loginTokens.has(link)).toBe(false)
		expect(state.loginTokens.get(hashLoginToken(link))).toEqual({
			listenerId: 5,
			used: false,
			codeHash: hashLoginCode(5, code),
		})
	})

	it('signs in once with the link, preserves next on expired links, and refuses reuse', async () => {
		await requestSignIn(IDLE, form({ email: 'ana@example.com' }))
		const token = /token=([0-9a-f]{64})/.exec(state.mailer.sent[0]?.text ?? '')?.[1] ?? ''
		await expect(confirmSignIn(form({ token }))).rejects.toMatchObject({
			digest: expect.stringMatching(/^NEXT_REDIRECT;.*\/account/),
		})
		expect(state.setCookies.map((cookie) => cookie.name)).toEqual([LISTENER_COOKIE])
		await expect(confirmSignIn(form({ token }))).rejects.toMatchObject({
			digest: expect.stringMatching(/^NEXT_REDIRECT;.*\/signin\?error=expired/),
		})
		await expect(
			confirmSignIn(form({ token: 'nope', next: '/oauth/authorize?client_id=abc' }))
		).rejects.toMatchObject({
			digest: expect.stringMatching(/\/signin\?error=expired&next=%2Foauth%2Fauthorize/),
		})
	})

	it('signs in with the 6-digit code in place and rejects reuse or wrong codes', async () => {
		await requestSignIn(IDLE, form({ email: 'ana@example.com' }))
		const code = /^(\d{6}) is your Diffcast sign in code$/.exec(
			state.mailer.sent[0]?.subject ?? ''
		)?.[1]
		if (!code) throw new Error('missing code')
		const wrong = await verifySignInCode(IDLE, form({ email: 'ana@example.com', code: '000000' }))
		expect(wrong.status).toBe('error')
		await expect(
			verifySignInCode(
				IDLE,
				form({ email: 'ana@example.com', code: `${code.slice(0, 3)} ${code.slice(3)}` })
			)
		).rejects.toMatchObject({
			digest: expect.stringMatching(/^NEXT_REDIRECT;.*\/account/),
		})
		expect(state.setCookies.map((cookie) => cookie.name)).toEqual([LISTENER_COOKIE])
		const replay = await verifySignInCode(IDLE, form({ email: 'ana@example.com', code }))
		expect(replay.status).toBe('error')
	})

	it('throttles per email without saying so, and per IP', async () => {
		for (let index = 0; index < 5; index += 1) {
			state.ip = `192.0.2.${index}`
			await requestSignIn(IDLE, form({ email: 'ana@example.com' }))
		}
		expect(state.mailer.sent).toHaveLength(3)
		state.ip = '198.51.100.1'
		for (let index = 0; index < 10; index += 1) {
			await requestSignIn(IDLE, form({ email: `x${index}@example.com` }))
		}
		expect((await requestSignIn(IDLE, form({ email: 'y@example.com' }))).status).toBe('error')
	})
})

describe('account actions', () => {
	it('need a listener session and act only on its listener', async () => {
		await expect(saveAccountDays(IDLE, form({ days: ['1'] }))).rejects.toMatchObject({
			digest: expect.stringMatching(/\/signin/),
		})
		state.cookie = session()
		expect(await saveAccountDays(IDLE, form({ days: ['3', '1'], listenerId: '9' }))).toEqual({
			status: 'saved',
			message: 'Days saved.',
		})
		expect(state.days).toEqual([{ listenerId: 5, days: [1, 3] }])
	})

	it('save episode feedback only on the session listener own episode', async () => {
		vi.stubEnv('RESEND_API_KEY', 're_test')
		await expect(
			submitAccountFeedback(IDLE, form({ episodeId: '50', listened: 'yes' }))
		).rejects.toMatchObject({ digest: expect.stringMatching(/\/signin/) })
		state.cookie = session()
		expect(
			await submitAccountFeedback(IDLE, form({ episodeId: '51', listened: 'yes', note: 'x' }))
		).toEqual({ status: 'error', message: 'Unknown episode.' })
		expect(
			await submitAccountFeedback(
				IDLE,
				form({ episodeId: '50', listened: 'partly', useful: 'down', note: 'Too long' })
			)
		).toEqual({ status: 'saved', message: 'Thanks, saved.' })
		expect(state.episodeFeedback).toEqual([
			{ episodeId: 50, input: { listened: 'partly', useful: 'down', note: 'Too long' } },
		])
		expect(state.mailer.sent.map((message) => message.subject)).toEqual([
			'Diffcast episode note from listener 5',
		])
	})

	it('send product feedback from the account page', async () => {
		vi.stubEnv('RESEND_API_KEY', 're_test')
		await expect(
			sendAccountFeedback(IDLE, form({ kind: 'bug', message: 'x' }))
		).rejects.toMatchObject({ digest: expect.stringMatching(/\/signin/) })
		state.cookie = session()
		expect((await sendAccountFeedback(IDLE, form({ kind: 'bug', message: ' ' }))).status).toBe(
			'error'
		)
		expect(
			await sendAccountFeedback(
				IDLE,
				form({ kind: 'bug', message: 'Feed is late', listenerId: '9' })
			)
		).toEqual({ status: 'saved', message: 'Thanks, sent.' })
		expect(state.productFeedback).toEqual([
			{ listenerId: 5, source: 'web', kind: 'bug', message: 'Feed is late', page: '/account' },
		])
		expect(state.mailer.sent).toHaveLength(1)
	})

	it('refuses a session from an older epoch', async () => {
		state.cookie = signListenerSession({ listenerId: 5, epoch: 1 }, listenerSigningKey())
		await expect(saveAccountDays(IDLE, form({ days: ['1'] }))).rejects.toMatchObject({
			digest: expect.stringMatching(/\/signin/),
		})
		expect(state.days).toEqual([])
	})

	it('issues a new feed link and revokes the old ones only when asked, ending other sessions', async () => {
		state.cookie = session()
		const kept = await issueAccountFeedLink({ status: 'idle' }, form({}))
		expect(kept).toMatchObject({ status: 'issued', revoked: false })
		expect(state.epochs.get(5)).toBe(2)
		const otherBrowser = session()
		const revoked = await issueAccountFeedLink({ status: 'idle' }, form({ revokeOld: 'on' }))
		expect(revoked).toMatchObject({
			status: 'issued',
			revoked: true,
			feedUrl: expect.stringMatching(/^https:\/\/diffcast\.fm\/api\/feed\/[0-9a-f]{64}$/),
		})
		expect(state.revoked).toEqual([5])
		expect(state.tokens).toEqual([
			{ listenerId: 5, label: 'Account' },
			{ listenerId: 5, label: 'Account' },
		])
		expect(state.epochs.get(5)).toBe(3)
		expect(state.cookie).not.toBe(otherBrowser)
		expect((await saveAccountDays(IDLE, form({ days: ['2'] }))).status).toBe('saved')
		state.cookie = otherBrowser
		await expect(saveAccountDays(IDLE, form({ days: ['4'] }))).rejects.toMatchObject({
			digest: expect.stringMatching(/\/signin/),
		})
	})

	it('cancels the session listener at period end and records it at once', async () => {
		await expect(cancelSubscription()).rejects.toMatchObject({
			digest: expect.stringMatching(/\/signin/),
		})
		state.cookie = session()
		await cancelSubscription()
		expect(state.subscriptionUpdates).toEqual([
			{ id: 'sub_five', params: { cancel_at_period_end: true } },
		])
		expect(state.synced).toEqual([
			{
				subscriptionId: 'sub_five',
				status: 'active',
				periodEnd: new Date(1_800_000_000_000),
				cancelAt: new Date(1_800_000_000_000),
				cancelRequestedAt: new Date(1_790_000_000_000),
			},
		])
	})

	it('cancels nothing that is already canceling, comped or not served', async () => {
		state.cookie = session()
		state.account = { ...state.account, cancel_at: '2027-01-15 10:00:00+00' }
		await cancelSubscription()
		expect(state.subscriptionUpdates).toEqual([])
		for (const change of [{ comped: true }, { subscription_status: 'canceled' }]) {
			state.account = { ...state.account, cancel_at: null, ...change }
			await expect(cancelSubscription()).rejects.toThrow(/no subscription to cancel/)
		}
		expect(state.subscriptionUpdates).toEqual([])
	})

	it('removes only a passkey belonging to the session listener', async () => {
		state.cookie = session()
		await removePasskey(form({ passkeyId: '11' }))
		expect(state.removedPasskeys).toEqual([{ listenerId: 5, passkeyId: 11 }])
		await expect(removePasskey(form({ passkeyId: '99' }))).rejects.toThrow(/does not belong/)
	})

	it('signs out everywhere, this browser included', async () => {
		state.cookie = session()
		const otherBrowser = session()
		await expect(signOutEverywhere()).rejects.toMatchObject({
			digest: expect.stringMatching(/\/signin\?signed_out=everywhere/),
		})
		expect(state.epochs.get(5)).toBe(3)
		expect(state.cookie).toBeUndefined()
		state.cookie = otherBrowser
		await expect(saveAccountDays(IDLE, form({ days: ['4'] }))).rejects.toMatchObject({
			digest: expect.stringMatching(/\/signin/),
		})
	})
})

function session(): string {
	return signListenerSession(
		{ listenerId: 5, epoch: state.epochs.get(5) ?? 0 },
		listenerSigningKey()
	)
}
