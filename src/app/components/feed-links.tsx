import type { ListenerSurface } from '@/lib/analytics-schema'
import { CopyButton } from './copy-button'

export function UrlRow({
	label,
	value,
	trackFeedCopy,
}: {
	label: string
	value: string
	trackFeedCopy?: { surface: 'welcome' | ListenerSurface; linkType: 'feed' | 'episodes_page' }
}) {
	return (
		<div className="space-y-1">
			<p className="text-sm font-medium">{label}</p>
			<div className="flex items-center gap-2">
				<code className="code-chip">{value}</code>
				<CopyButton value={value} label={label} trackFeedCopy={trackFeedCopy} />
			</div>
		</div>
	)
}

export function FeedLinks({
	feedUrl,
	pageUrl,
	surface,
}: {
	feedUrl: string
	pageUrl: string
	surface?: 'welcome' | ListenerSurface
}) {
	return (
		<div className="card space-y-4 border-warn-line bg-warn-soft">
			<p className="text-sm">Shown once. Keep both private.</p>
			<UrlRow
				label="Feed URL"
				value={feedUrl}
				trackFeedCopy={surface ? { surface, linkType: 'feed' } : undefined}
			/>
			<UrlRow
				label="Your episodes"
				value={pageUrl}
				trackFeedCopy={surface ? { surface, linkType: 'episodes_page' } : undefined}
			/>
			<div className="space-y-1 text-sm text-pretty">
				<p>
					<span className="font-medium">Apple Podcasts:</span> open Library, tap the ••• menu,
					choose Follow a Show by URL, then paste the feed URL.
				</p>
				<p>
					<span className="font-medium">Overcast:</span> tap +, choose Add URL, then paste it.
				</p>
				<p className="text-muted">Any podcast app that can follow a show by URL works.</p>
			</div>
		</div>
	)
}
