'use client'

import { track } from '@vercel/analytics'
import type { AnalyticsEventMap, AnalyticsEventName, EventArgs } from './analytics-schema'

export function trackEvent<K extends AnalyticsEventName>(name: K, ...args: EventArgs<K>): void {
	if (typeof window === 'undefined') return
	const properties = args[0] as AnalyticsEventMap[K] | undefined
	try {
		if (properties && Object.keys(properties).length > 0) {
			track(name, properties)
		} else {
			track(name)
		}
	} catch {
		// Analytics must never interrupt user interactions.
	}
}
