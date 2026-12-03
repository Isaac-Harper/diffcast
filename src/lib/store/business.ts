import { sql } from '../db'
import { SMOKE_MODEL } from '../business'
import type { BusinessCounts, RefSignups } from '../business'
import { servedListener } from './served'

export async function businessCounts(): Promise<BusinessCounts> {
	const rows = (await sql`
		WITH billing AS (
			SELECT l.comped, l.cancel_at, l.service_ended_at, ${servedListener()} AS served
			FROM listeners l
		), costed AS (
			SELECT e.created_at, l.comped,
				coalesce((e.metrics->>'llmCostUsd')::float8, 0) + coalesce((e.metrics->>'ttsCostUsd')::float8, 0)
					AS cost
			FROM episodes e JOIN listeners l ON l.id = e.listener_id
			WHERE coalesce(e.metrics->>'model', '') <> ${SMOKE_MODEL}
				AND e.created_at >= now() - interval '30 days'
		)
		SELECT
			(SELECT count(*)::int FROM billing WHERE served) AS served,
			(SELECT count(*)::int FROM billing WHERE served AND NOT comped) AS paying,
			(SELECT count(*)::int FROM billing WHERE served AND comped) AS comped,
			(SELECT count(*)::int FROM billing WHERE served AND NOT comped AND cancel_at IS NOT NULL)
				AS canceling,
			(SELECT count(*)::int FROM billing WHERE service_ended_at >= date_trunc('week', now()))
				AS "endedThisWeek",
			(SELECT count(*)::int FROM signups WHERE created_at >= date_trunc('week', now()))
				AS "signupsStarted",
			(SELECT count(*)::int FROM signups WHERE completed_at >= date_trunc('week', now()))
				AS "signupsCompleted",
			(SELECT count(*)::int FROM costed WHERE created_at >= date_trunc('day', now()))
				AS "episodesToday",
			(SELECT count(*)::int FROM job_runs WHERE status = 'fail' AND at >= date_trunc('day', now()))
				AS "failuresToday",
			(SELECT avg(cost) FROM costed WHERE created_at >= now() - interval '7 days') AS "averageCost7",
			(SELECT max(cost) FROM costed WHERE created_at >= now() - interval '7 days') AS "maxCost7",
			(SELECT coalesce(sum(cost), 0)::float8 FROM costed) AS "episodeCost30",
			(SELECT coalesce(sum(cost), 0)::float8 FROM costed WHERE NOT comped) AS "payingEpisodeCost30"
	`) as BusinessCounts[]
	const row = rows[0]
	if (!row) throw new Error('Business counts returned no row')
	return row
}

export async function signupsByRef(): Promise<RefSignups[]> {
	return (await sql`
		SELECT signup_ref AS ref, count(*)::int AS started, count(completed_at)::int AS completed
		FROM signups WHERE created_at >= now() - interval '30 days'
		GROUP BY signup_ref ORDER BY started DESC, signup_ref NULLS LAST
	`) as RefSignups[]
}
