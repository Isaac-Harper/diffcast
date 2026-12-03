import { currentMailer } from './email/resend-mailer'
import { gatewayCreditLowEmail } from './email/templates'
import { CONTACT_EMAIL } from './site'
import { listServedListeners } from './store/listeners'
import { consumeDurableLimit } from './store/rate-limit'
import type { CreditRequest, CreditResponse } from '@shared/contract'

const MINIMUM_THRESHOLD_USD = 5
const DAILY_COST_PER_LISTENER_USD = 0.6
const RUNWAY_DAYS = 3
const ALERT_WINDOW_MS = 24 * 60 * 60 * 1000

export const CREDIT_ALERT_KEY = 'credit-alert'

export function creditThresholdUsd(servedListeners: number): number {
	return Math.max(
		MINIMUM_THRESHOLD_USD,
		Math.round(servedListeners * DAILY_COST_PER_LISTENER_USD * RUNWAY_DAYS * 100) / 100
	)
}

export async function alertLowCredit(credit: CreditRequest): Promise<CreditResponse> {
	const servedListeners = (await listServedListeners()).length
	const thresholdUsd = creditThresholdUsd(servedListeners)
	const low = credit.balanceUsd < thresholdUsd
	const result = { thresholdUsd, servedListeners, low, alerted: false }
	if (!low || !process.env['RESEND_API_KEY']) return result
	if (await consumeDurableLimit(CREDIT_ALERT_KEY, 1, ALERT_WINDOW_MS)) return result

	const to = process.env['DIFFCAST_ALERT_EMAIL'] ?? CONTACT_EMAIL
	try {
		await currentMailer().send(
			gatewayCreditLowEmail({ to, ...credit, thresholdUsd, servedListeners })
		)
	} catch (error) {
		console.error('credit alert email failed', error)
		return result
	}
	return { ...result, alerted: true }
}
