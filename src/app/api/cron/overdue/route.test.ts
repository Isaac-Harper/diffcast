import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeMailer } from '@/lib/email/fake-mailer'
import { replaceMailer } from '@/lib/email/resend-mailer'
import { GET as overdue } from './route'

const SECRET = 'cron-secret-'.padEnd(32, 'c')
const LA = 'America/Los_Angeles'

const state = vi.hoisted(() => ({
	listeners: [] as { id: number; timezone: string; days: number[] }[],
	firstEpisodeSince: new Map<number, Date>(),
	episodeKeys: new Set<string>(),
	limits: new Map<string, number>(),
}))

vi.mock('@/lib/db', () => ({
	sql: () => {
		throw new Error('The database must not be used in this test')
	},
}))
vi.mock('@/lib/store/listeners', () => ({
	listServedListeners: async () => state.listeners,
}))
vi.mock('@/lib/store/episodes', () => ({
	listenersAwaitingFirstEpisode: async (ids: number[]) =>
		new Map([...state.firstEpisodeSince].filter(([id]) => ids.includes(id))),
	existingEpisodeKeys: async (pairs: { listenerId: number; date: string }[]) =>
		new Set(
			pairs
				.map((pair) => `${pair.listenerId}:${pair.date}`)
				.filter((key) => state.episodeKeys.has(key))
		),
}))
vi.mock('@/lib/store/rate-limit', () => ({
	consumeDurableLimit: async (key: string, max: number) => {
		const count = (state.limits.get(key) ?? 0) + 1
		state.limits.set(key, count)
		return count > max
	},
}))

let mailer = new FakeMailer()

function cronRequest(auth?: string): Request {
	const headers = new Headers()
	if (auth !== undefined) headers.set('authorization', auth)
	return new Request('http://localhost/api/cron/overdue', { headers })
}

beforeEach(() => {
	vi.useRealTimers()
	vi.stubEnv('CRON_SECRET', SECRET)
	vi.stubEnv('RESEND_API_KEY', 're_test')
	vi.stubEnv('DIFFCAST_ALERT_EMAIL', 'owner@example.com')
	state.listeners = [{ id: 1, timezone: LA, days: [1, 2, 3, 4, 5, 6, 7] }]
	state.firstEpisodeSince = new Map()
	state.episodeKeys = new Set()
	state.limits = new Map()
	mailer = new FakeMailer()
	replaceMailer(mailer)
})

afterAll(() => {
	vi.useRealTimers()
	vi.unstubAllEnvs()
})

describe('overdue cron auth', () => {
	it('answers 401 without the cron secret and does no work', async () => {
		vi.setSystemTime(new Date('2026-11-17T05:35:00-08:00'))
		for (const auth of [
			undefined,
			'Bearer wrong-secret-of-enough-length',
			SECRET,
			`Basic ${SECRET}`,
		]) {
			expect((await overdue(cronRequest(auth))).status).toBe(401)
		}
		vi.stubEnv('CRON_SECRET', '')
		expect((await overdue(cronRequest('Bearer '))).status).toBe(401)
		vi.stubEnv('CRON_SECRET', 'short')
		expect((await overdue(cronRequest('Bearer short'))).status).toBe(401)
		expect(mailer.sent).toEqual([])
		expect(state.limits.size).toBe(0)
	})

	it('runs with the bearer secret', async () => {
		vi.setSystemTime(new Date('2026-11-17T09:00:00-08:00'))
		const response = await overdue(cronRequest(`Bearer ${SECRET}`))
		expect(response.status).toBe(200)
		expect(await response.json()).toEqual({ overdueCount: 0, alertedCount: 0 })
	})
})

describe('overdue alert', () => {
	it('alerts once per listener and local date', async () => {
		vi.setSystemTime(new Date('2026-11-17T05:35:00-08:00'))
		const first = await overdue(cronRequest(`Bearer ${SECRET}`))
		expect(await first.json()).toEqual({ overdueCount: 1, alertedCount: 1 })
		expect(mailer.sent).toHaveLength(1)
		expect(mailer.sent[0]?.to).toBe('owner@example.com')

		vi.setSystemTime(new Date('2026-11-17T06:35:00-08:00'))
		const again = await overdue(cronRequest(`Bearer ${SECRET}`))
		expect(await again.json()).toEqual({ overdueCount: 1, alertedCount: 0 })
		expect(mailer.sent).toHaveLength(1)

		vi.setSystemTime(new Date('2026-11-18T05:35:00-08:00'))
		await overdue(cronRequest(`Bearer ${SECRET}`))
		expect(mailer.sent).toHaveLength(2)
	})

	it('skips listeners whose episode exists', async () => {
		vi.setSystemTime(new Date('2026-11-17T05:35:00-08:00'))
		state.episodeKeys.add('1:2026-11-17')
		const response = await overdue(cronRequest(`Bearer ${SECRET}`))
		expect(await response.json()).toEqual({ overdueCount: 0, alertedCount: 0 })
		expect(mailer.sent).toEqual([])
	})

	it('alerts for a missing first episode only after the grace period', async () => {
		state.firstEpisodeSince.set(1, new Date('2026-11-17T13:00:00-08:00'))
		vi.setSystemTime(new Date('2026-11-17T14:35:00-08:00'))
		expect(await (await overdue(cronRequest(`Bearer ${SECRET}`))).json()).toEqual({
			overdueCount: 0,
			alertedCount: 0,
		})
		vi.setSystemTime(new Date('2026-11-17T15:35:00-08:00'))
		expect(await (await overdue(cronRequest(`Bearer ${SECRET}`))).json()).toEqual({
			overdueCount: 1,
			alertedCount: 1,
		})
	})
})
