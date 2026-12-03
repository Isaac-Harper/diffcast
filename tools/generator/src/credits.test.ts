import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkGatewayCredits, fetchGatewayCredits } from './credits.ts'
import type { JobClient } from './job-api.ts'

afterEach(() => {
	vi.unstubAllGlobals()
})

function stubGateway(status: number, body: unknown): void {
	vi.stubGlobal(
		'fetch',
		vi.fn(async () => new Response(JSON.stringify(body), { status }))
	)
}

describe('fetchGatewayCredits', () => {
	it('turns the USD strings into numbers', async () => {
		stubGateway(200, {
			balance: '12.50',
			token_pass: { remaining: '3.25', resets_at: '2026-12-10T00:00:00Z' },
			total_used: '40',
		})
		expect(await fetchGatewayCredits('key')).toEqual({
			balanceUsd: 12.5,
			tokenPassRemainingUsd: 3.25,
			tokenPassResetsAt: '2026-12-10T00:00:00Z',
		})
	})

	it('accepts no Token Pass or an unlimited one', async () => {
		stubGateway(200, { balance: '1', token_pass: null, total_used: '0' })
		expect(await fetchGatewayCredits('key')).toEqual({
			balanceUsd: 1,
			tokenPassRemainingUsd: null,
			tokenPassResetsAt: null,
		})
		stubGateway(200, {
			balance: '1',
			token_pass: { remaining: null, resets_at: '2026-12-10T00:00:00Z' },
			total_used: '0',
		})
		expect((await fetchGatewayCredits('key')).tokenPassRemainingUsd).toBeNull()
	})
})

describe('checkGatewayCredits', () => {
	it('only warns when the check fails and never reports', async () => {
		stubGateway(401, { error: 'no' })
		const reportCredit = vi.fn()
		await expect(
			checkGatewayCredits('key', { reportCredit } as unknown as JobClient)
		).resolves.toBeUndefined()
		expect(reportCredit).not.toHaveBeenCalled()
	})

	it('only warns when reporting fails', async () => {
		stubGateway(200, { balance: '2', token_pass: null, total_used: '0' })
		const reportCredit = vi.fn(async () => {
			throw new Error('app down')
		})
		await expect(
			checkGatewayCredits('key', { reportCredit } as unknown as JobClient)
		).resolves.toBeUndefined()
		expect(reportCredit).toHaveBeenCalledWith({
			balanceUsd: 2,
			tokenPassRemainingUsd: null,
			tokenPassResetsAt: null,
		})
	})
})
