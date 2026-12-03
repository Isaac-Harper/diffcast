import { describe, expect, it, vi } from 'vitest'
import {
	attachCheckoutSession,
	createSignup,
	signupForSession,
	syncSubscription,
	upsertPaidListener,
} from './billing'
import type { SubscriptionState } from './billing'
import { businessCounts } from './business'
import { latestEpisodeDate } from './episodes'
import { listInterests } from './interests'
import { getListener } from './listeners'

vi.mock('../db', async () => {
	const { createTestDatabase } = await import('@/test/pglite')
	return createTestDatabase()
})

const db = (await import('../db')) as unknown as {
	query: (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>
}

const PERIOD_END = new Date('2026-12-18T10:00:00Z')
let counter = 0

async function subscriber(comped = false): Promise<{ listenerId: number; subscriptionId: string }> {
	counter += 1
	const subscriptionId = `sub_${counter}`
	const rows = await db.query(
		`INSERT INTO listeners (name, email, timezone, comped, stripe_customer_id,
			stripe_subscription_id, subscription_status, current_period_end)
		VALUES ('Test', 'test@example.com', 'UTC', $1, $2, $3, 'active', $4) RETURNING id`,
		[comped, `cus_${counter}`, subscriptionId, PERIOD_END.toISOString()]
	)
	return { listenerId: rows[0]?.['id'] as number, subscriptionId }
}

function state(subscriptionId: string, overrides: Partial<SubscriptionState>): SubscriptionState {
	return {
		subscriptionId,
		status: 'active',
		periodEnd: PERIOD_END,
		cancelAt: null,
		cancelRequestedAt: null,
		...overrides,
	}
}

describe('subscription sync', () => {
	it('records a scheduled cancel while service continues, then ends service once', async () => {
		const { listenerId, subscriptionId } = await subscriber()
		const requested = new Date('2026-11-18T09:00:00Z')
		const scheduled = await syncSubscription(
			state(subscriptionId, { cancelAt: PERIOD_END, cancelRequestedAt: requested })
		)
		expect(scheduled?.serviceEnded).toBe(false)
		expect(await getListener(listenerId)).toMatchObject({
			subscription_status: 'active',
			service_ended_at: null,
		})
		expect(new Date((await getListener(listenerId))?.cancel_at ?? '')).toEqual(PERIOD_END)
		expect(new Date((await getListener(listenerId))?.cancel_requested_at ?? '')).toEqual(requested)
		expect((await businessCounts()).canceling).toBeGreaterThanOrEqual(1)

		const ended = await syncSubscription(
			state(subscriptionId, {
				status: 'canceled',
				cancelAt: PERIOD_END,
				cancelRequestedAt: requested,
			})
		)
		expect(ended).toMatchObject({
			previousStatus: 'active',
			status: 'canceled',
			serviceEnded: true,
		})
		const endedAt = (await getListener(listenerId))?.service_ended_at
		expect(endedAt).not.toBeNull()

		const replay = await syncSubscription(state(subscriptionId, { status: 'canceled' }))
		expect(replay?.serviceEnded).toBe(false)
		expect((await getListener(listenerId))?.service_ended_at).toBe(endedAt)
		expect((await businessCounts()).endedThisWeek).toBeGreaterThanOrEqual(1)
	})

	it('clears a renewed cancel and the end of service when it is served again', async () => {
		const { listenerId, subscriptionId } = await subscriber()
		await syncSubscription(state(subscriptionId, { cancelAt: PERIOD_END }))
		await syncSubscription(state(subscriptionId, {}))
		expect((await getListener(listenerId))?.cancel_at).toBeNull()

		await syncSubscription(state(subscriptionId, { status: 'unpaid' }))
		expect((await getListener(listenerId))?.service_ended_at).not.toBeNull()
		await syncSubscription(state(subscriptionId, {}))
		expect((await getListener(listenerId))?.service_ended_at).toBeNull()
	})

	it('treats past_due as served and never ends service for a comped listener', async () => {
		const paying = await subscriber()
		expect(
			(await syncSubscription(state(paying.subscriptionId, { status: 'past_due' })))?.serviceEnded
		).toBe(false)
		const comped = await subscriber(true)
		const change = await syncSubscription(state(comped.subscriptionId, { status: 'canceled' }))
		expect(change?.serviceEnded).toBe(false)
		expect((await getListener(comped.listenerId))?.service_ended_at).toBeNull()
	})

	it('answers null for a subscription it does not know', async () => {
		expect(await syncSubscription(state('sub_unknown', {}))).toBeNull()
	})
})

async function signup(
	email: string,
	interestsText: string,
	sessionId: string,
	signupRef: string | null = null
): Promise<number> {
	const id = await createSignup({
		email,
		timezone: 'Europe/Berlin',
		interestsText,
		stackText: '',
		days: [1, 3, 5],
		signupRef,
	})
	await attachCheckoutSession(id, sessionId)
	return id
}

describe('paid listener upsert', () => {
	it('seeds the signup interests in order and returns the schedule', async () => {
		const signupId = await signup('ana@example.com', 'Rust, Open source', 'cs_test_a')
		expect((await signupForSession('cs_test_a'))?.interests_text).toBe('Rust, Open source')
		const listener = await upsertPaidListener({
			signupId,
			name: 'Ana',
			email: 'ana@example.com',
			timezone: 'Europe/Berlin',
			interests: ['Rust', 'Open source'],
			stack: [],
			days: [1, 3, 5],
			signupRef: null,
			customerId: 'cus_a',
			subscription: state('sub_a', {}),
		})
		expect(listener).toEqual({ id: expect.any(Number), timezone: 'Europe/Berlin', days: [1, 3, 5] })
		expect((await listInterests(listener.id)).map((interest) => interest.topic)).toEqual([
			'Rust',
			'Open source',
		])
		expect(await latestEpisodeDate(listener.id)).toBeNull()
	})

	it('revives a returning listener with updated schedule and keeps interests unless replaced', async () => {
		const first = await signup('bo@example.com', 'Databases', 'cs_test_b1')
		const original = await upsertPaidListener({
			signupId: first,
			name: 'Bo',
			email: 'bo@example.com',
			timezone: 'Asia/Tokyo',
			interests: ['Databases'],
			stack: [],
			days: [6],
			signupRef: null,
			customerId: 'cus_b',
			subscription: state('sub_b1', {}),
		})
		await db.query(
			`INSERT INTO episodes (listener_id, published_on, title, summary, story_count, segments, turns,
				metrics, audio_url, audio_bytes, duration_seconds)
			VALUES ($1, '2026-11-14', 'T', 'S', 3, '[]', '[]', '{}', 'a.mp3', 1, 600)`,
			[original.id]
		)
		const second = await signup('bo@example.com', 'Security and privacy', 'cs_test_b2')
		const revived = await upsertPaidListener({
			signupId: second,
			name: 'Bo',
			email: 'bo@example.com',
			timezone: 'Europe/Berlin',
			interests: ['Security and privacy'],
			stack: [],
			days: [1],
			signupRef: null,
			customerId: 'cus_b',
			subscription: state('sub_b2', {}),
		})
		expect(revived).toEqual({ id: original.id, timezone: 'Europe/Berlin', days: [1] })
		expect((await listInterests(original.id)).map((interest) => interest.topic)).toEqual([
			'Databases',
		])
		expect(await latestEpisodeDate(original.id)).toBe('2026-11-14')
	})

	it('stores the signup ref on the signup and the new listener, and keeps the first ref on return', async () => {
		const first = await signup('cy@example.com', '', 'cs_test_c1', 'cold-dec')
		expect((await signupForSession('cs_test_c1'))?.signup_ref).toBe('cold-dec')
		const listener = await upsertPaidListener({
			signupId: first,
			name: 'Cy',
			email: 'cy@example.com',
			timezone: 'Europe/Berlin',
			interests: [],
			stack: [],
			days: [1, 3, 5],
			signupRef: 'cold-dec',
			customerId: 'cus_c',
			subscription: state('sub_c1', {}),
		})
		expect((await getListener(listener.id))?.signup_ref).toBe('cold-dec')
		const second = await signup('cy@example.com', '', 'cs_test_c2', 'share')
		await upsertPaidListener({
			signupId: second,
			name: 'Cy',
			email: 'cy@example.com',
			timezone: 'Europe/Berlin',
			interests: [],
			stack: [],
			days: [1, 3, 5],
			signupRef: 'share',
			customerId: 'cus_c',
			subscription: state('sub_c2', {}),
		})
		expect((await getListener(listener.id))?.signup_ref).toBe('cold-dec')
		await expect(signup('cy@example.com', '', 'cs_test_c3', 'Not Valid')).rejects.toThrow()
	})
})
