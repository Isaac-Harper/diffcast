import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeMailer } from '@/lib/email/fake-mailer'
import { replaceMailer } from '@/lib/email/resend-mailer'
import { jobFailures } from '@/lib/job-auth'
import { POST as credit } from './route'

const JOB = 'job-token-'.padEnd(32, 'j')

const state = vi.hoisted(() => ({
	servedCount: 1,
	limits: new Map<string, number>(),
}))

vi.mock('@/lib/db', () => ({
	sql: () => {
		throw new Error('The database must not be used in this test')
	},
}))
vi.mock('@/lib/store/listeners', () => ({
	listServedListeners: async () => Array.from({ length: state.servedCount }, (_, id) => ({ id })),
}))
vi.mock('@/lib/store/rate-limit', () => ({
	consumeDurableLimit: async (key: string, max: number) => {
		const count = (state.limits.get(key) ?? 0) + 1
		state.limits.set(key, count)
		return count > max
	},
}))

let mailer = new FakeMailer()

function creditRequest(body: unknown, auth: string | null = `Bearer ${JOB}`): Request {
	const headers = new Headers({ 'content-type': 'application/json' })
	if (auth !== null) headers.set('authorization', auth)
	return new Request('http://localhost/api/jobs/credit', {
		method: 'POST',
		headers,
		body: typeof body === 'string' ? body : JSON.stringify(body),
	})
}

function reading(balanceUsd: number) {
	return {
		balanceUsd,
		tokenPassRemainingUsd: 3.5,
		tokenPassResetsAt: '2026-12-10T00:00:00.000Z',
	}
}

beforeEach(() => {
	jobFailures.clear()
	vi.stubEnv('DIFFCAST_JOB_TOKEN', JOB)
	vi.stubEnv('RESEND_API_KEY', 're_test')
	vi.stubEnv('DIFFCAST_ALERT_EMAIL', 'owner@example.com')
	state.servedCount = 1
	state.limits = new Map()
	mailer = new FakeMailer()
	replaceMailer(mailer)
})

afterAll(() => {
	vi.unstubAllEnvs()
})

describe('credit job route', () => {
	it('answers 401 without the job token and sends nothing', async () => {
		const response = await credit(creditRequest(reading(0), null))
		expect(response.status).toBe(401)
		expect(mailer.sent).toEqual([])
	})

	it('rejects a malformed body', async () => {
		expect((await credit(creditRequest('{'))).status).toBe(400)
		expect((await credit(creditRequest({ balanceUsd: 'lots' }))).status).toBe(400)
		expect((await credit(creditRequest({ ...reading(1), balanceUsd: -1 }))).status).toBe(400)
	})

	it('stays quiet while the balance is at or above the threshold', async () => {
		const response = await credit(creditRequest(reading(5)))
		expect(await response.json()).toEqual({
			thresholdUsd: 5,
			servedListeners: 1,
			low: false,
			alerted: false,
		})
		expect(mailer.sent).toEqual([])
	})

	it('emails once per 24 hours when the balance is low', async () => {
		const first = await credit(creditRequest(reading(4.25)))
		expect(await first.json()).toEqual({
			thresholdUsd: 5,
			servedListeners: 1,
			low: true,
			alerted: true,
		})
		expect(mailer.sent).toHaveLength(1)
		const sent = mailer.sent[0]
		expect(sent?.to).toBe('owner@example.com')
		expect(sent?.subject).toBe('Diffcast gateway credit low: $4.25 left')
		expect(sent?.text).toContain('$3.50, resets 2026-12-10T00:00:00.000Z')
		expect(sent?.text).toContain(
			'https://vercel.com/isaacs-projects-b02601f4/~/ai-gateway?modal=top-up'
		)

		const again = await credit(creditRequest(reading(4)))
		expect(await again.json()).toEqual({
			thresholdUsd: 5,
			servedListeners: 1,
			low: true,
			alerted: false,
		})
		expect(mailer.sent).toHaveLength(1)
	})

	it('scales the threshold with served listeners', async () => {
		state.servedCount = 10
		const response = await credit(creditRequest(reading(17.5)))
		expect(await response.json()).toMatchObject({ thresholdUsd: 18, low: true, alerted: true })
	})

	it('reports low without emailing when mail is not configured', async () => {
		vi.stubEnv('RESEND_API_KEY', '')
		const response = await credit(creditRequest(reading(1)))
		expect(await response.json()).toMatchObject({ low: true, alerted: false })
		expect(mailer.sent).toEqual([])
		expect(state.limits.size).toBe(0)
	})
})
