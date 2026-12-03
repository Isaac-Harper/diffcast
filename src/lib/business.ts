export const STANDARD_PRICE_USD = 29
export const STRIPE_FEE_RATE = 0.029
export const STRIPE_FEE_FIXED_USD = 0.3
export const SMOKE_MODEL = 'smoke'

export interface BusinessCounts {
	served: number
	paying: number
	comped: number
	canceling: number
	endedThisWeek: number
	signupsStarted: number
	signupsCompleted: number
	episodesToday: number
	failuresToday: number
	averageCost7: number | null
	maxCost7: number | null
	episodeCost30: number
	payingEpisodeCost30?: number
}

export interface RefSignups {
	ref: string | null
	started: number
	completed: number
}

export interface BusinessReport extends BusinessCounts {
	mrr: number
	revenue30: number
	stripeFees30: number
	payingEpisodeCost30: number
	margin30: number
}

export function businessReport(counts: BusinessCounts): BusinessReport {
	const mrr = counts.paying * STANDARD_PRICE_USD
	const stripeFees30 =
		Math.round(
			counts.paying * (STANDARD_PRICE_USD * STRIPE_FEE_RATE + STRIPE_FEE_FIXED_USD) * 100
		) / 100
	const payingEpisodeCost30 = counts.payingEpisodeCost30 ?? counts.episodeCost30
	const margin30 = Math.round((mrr - payingEpisodeCost30 - stripeFees30) * 100) / 100
	return { ...counts, mrr, revenue30: mrr, stripeFees30, payingEpisodeCost30, margin30 }
}
