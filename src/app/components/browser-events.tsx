'use client'

import { Analytics } from '@vercel/analytics/next'
import type { BeforeSendEvent } from '@vercel/analytics/next'
import Link from 'next/link'
import type { ComponentProps } from 'react'
import { useEffect, useRef } from 'react'
import { trackEvent } from '@/lib/analytics-client'
import type { AnalyticsEventMap } from '@/lib/analytics-schema'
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

export function TrackOnMount({ event }: { event: 'checkout_canceled' }) {
	const sent = useRef(false)
	useEffect(() => {
		if (sent.current) return
		sent.current = true
		trackEvent(event)
	}, [event])
	return null
}

type CtaLocation = AnalyticsEventMap['cta_clicked']['location']

export function TrackedLink({
	location,
	href,
	onClick,
	...props
}: ComponentProps<typeof Link> & { location: CtaLocation }) {
	const target = typeof href === 'string' ? href : (href.pathname ?? '')
	return (
		<Link
			href={href}
			onClick={(event) => {
				trackEvent('cta_clicked', { location, target })
				onClick?.(event)
			}}
			{...props}
		/>
	)
}

function publicOnly(event: BeforeSendEvent): BeforeSendEvent | null {
	const url = publicAnalyticsUrl(event.url)
	return url === null ? null : { ...event, url }
}

export function PublicAnalytics() {
	return <Analytics beforeSend={publicOnly} />
}
