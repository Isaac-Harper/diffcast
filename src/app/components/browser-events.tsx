'use client'

import { Analytics } from '@vercel/analytics/next'
import type { BeforeSendEvent } from '@vercel/analytics/next'
import { useEffect } from 'react'
import { EVENTS_PATH, publicAnalyticsUrl } from '@/lib/events'
import type { BrowserEventKind } from '@/lib/events'

export function recordBrowserEvent(kind: BrowserEventKind): void {
	navigator.sendBeacon(EVENTS_PATH, JSON.stringify({ kind }))
}

export function RecordOnView({ kind }: { kind: BrowserEventKind }) {
	useEffect(() => {
		recordBrowserEvent(kind)
	}, [kind])
	return null
}

function publicOnly(event: BeforeSendEvent): BeforeSendEvent | null {
	const url = publicAnalyticsUrl(event.url)
	return url === null ? null : { ...event, url }
}

export function PublicAnalytics() {
	return <Analytics beforeSend={publicOnly} />
}
