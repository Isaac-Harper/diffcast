import { track } from '@vercel/analytics/server'
import { headers } from 'next/headers'
import type { AnalyticsEventMap, AnalyticsEventName, EventArgs } from './analytics-schema'

type MinimalHeaders = { 'user-agent'?: string; 'x-forwarded-for'?: string }

function sanitizeHeaders(raw: Headers | null): MinimalHeaders {
	if (!raw) return {}
	const userAgent = raw.get('user-agent')
	const forwardedFor = raw.get('x-forwarded-for')
	const out: MinimalHeaders = {}
	if (userAgent) out['user-agent'] = userAgent
	if (forwardedFor) out['x-forwarded-for'] = forwardedFor
	return out
}

async function resolveHeaders(provided?: Headers): Promise<MinimalHeaders> {
	if (provided) return sanitizeHeaders(provided)
	try {
		return sanitizeHeaders(await headers())
	} catch {
		return {}
	}
}

export async function trackServerEvent<K extends AnalyticsEventName>(
	name: K,
	...args: [...EventArgs<K>, requestHeaders?: Headers]
): Promise<void> {
	if (process.env.NODE_ENV === 'test') return
	const hasProps = args.length > 0 && !(args[0] instanceof Headers) && args[0] !== undefined
	const properties = (hasProps ? args[0] : undefined) as AnalyticsEventMap[K] | undefined
	const providedHeaders = (hasProps ? args[1] : args[0]) as Headers | undefined

	try {
		const cleanHeaders = await resolveHeaders(providedHeaders)
		if (properties && Object.keys(properties).length > 0) {
			await track(name, properties, { headers: cleanHeaders })
		} else {
			await track(name, undefined, { headers: cleanHeaders })
		}
	} catch {
		// Analytics must never break server actions, webhooks, or MCP tools.
	}
}
