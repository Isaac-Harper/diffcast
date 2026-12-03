import { z } from 'zod'
import type { CreditRequest } from '../../../shared/contract.ts'
import type { JobClient } from './job-api.ts'
import { log } from './log.ts'

const CREDITS_URL = 'https://ai-gateway.vercel.sh/v1/credits'
const CREDITS_TIMEOUT_MS = 15 * 1000

const usdString = z
	.string()
	.transform((value) => Number(value))
	.pipe(z.number().finite())

const gatewayCreditsSchema = z.object({
	balance: usdString,
	token_pass: z.object({ remaining: usdString.nullable(), resets_at: z.string() }).nullable(),
})

export async function fetchGatewayCredits(apiKey: string): Promise<CreditRequest> {
	const response = await fetch(CREDITS_URL, {
		headers: { authorization: `Bearer ${apiKey}` },
		signal: AbortSignal.timeout(CREDITS_TIMEOUT_MS),
	})
	const text = await response.text()
	if (!response.ok) throw new Error(`credits answered ${response.status}: ${text.slice(0, 300)}`)
	const credits = gatewayCreditsSchema.parse(JSON.parse(text))
	return {
		balanceUsd: credits.balance,
		tokenPassRemainingUsd: credits.token_pass?.remaining ?? null,
		tokenPassResetsAt: credits.token_pass?.resets_at ?? null,
	}
}

export async function checkGatewayCredits(apiKey: string, jobs: JobClient): Promise<void> {
	try {
		const credits = await fetchGatewayCredits(apiKey)
		log(`gateway credit: $${credits.balanceUsd.toFixed(2)}`)
		await jobs.reportCredit(credits)
	} catch (error) {
		log(`warning: credit check failed: ${error instanceof Error ? error.message : String(error)}`)
	}
}
