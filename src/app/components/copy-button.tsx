'use client'

import { Button } from '@ui-sdk/react/button'
import { useState } from 'react'
import { trackEvent } from '@/lib/analytics-client'
import type { ListenerSurface } from '@/lib/analytics-schema'

export function CopyButton({
	value,
	label,
	onCopy,
	trackFeedCopy,
	className = '',
}: {
	value: string
	label: string
	onCopy?: () => void
	trackFeedCopy?: { surface: 'welcome' | ListenerSurface; linkType: 'feed' | 'episodes_page' }
	className?: string
}) {
	const [copied, setCopied] = useState(false)

	async function copy() {
		await navigator.clipboard.writeText(value)
		setCopied(true)
		onCopy?.()
		if (trackFeedCopy) {
			trackEvent('feed_url_copied', {
				surface: trackFeedCopy.surface,
				link_type: trackFeedCopy.linkType,
			})
		}
		setTimeout(() => setCopied(false), 1500)
	}

	return (
		<Button
			onClick={copy}
			className={`shrink-0 font-mono text-xs ${
				copied ? 'border-add! bg-add! text-[#051a0f]!' : ''
			} ${className}`}
		>
			<span aria-live="polite">
				{copied ? 'Copied' : 'Copy'}
				<span className="sr-only"> {label}</span>
			</span>
		</Button>
	)
}
