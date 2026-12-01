import { Button } from '@ui-sdk/react/button'
import type { Segment } from '@shared/contract'
import { formatClock } from './audio-player'

export function SegmentList({
	segments,
	onSeek,
}: {
	segments: Segment[]
	onSeek?: (seconds: number) => void
}) {
	return (
		<ol className="space-y-3">
			{segments.map((segment) => {
				const start = segment.startSeconds
				return (
					<li key={segment.heading}>
						<div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
							{onSeek && start !== undefined && (
								<Button
									type="button"
									data-size="xs"
									onClick={() => onSeek(start)}
									aria-label={`Jump to ${segment.heading} at ${formatClock(start)}`}
									className="border-line bg-sunken font-mono text-muted tabular-nums hover:border-edge hover:text-fg"
								>
									{formatClock(start)}
								</Button>
							)}
							<p className="font-medium">{segment.heading}</p>
						</div>
						{segment.packages.length > 0 && (
							<p className="font-mono text-xs text-muted">{segment.packages.join(', ')}</p>
						)}
						<ul className="mt-1 space-y-0.5 text-sm">
							{segment.sources.map((source) => (
								<li key={source.url}>
									<a
										href={source.url}
										target="_blank"
										rel="noopener noreferrer"
										className="break-words underline decoration-edge underline-offset-2 hover:decoration-fg"
									>
										{source.title}
									</a>
								</li>
							))}
						</ul>
					</li>
				)
			})}
		</ol>
	)
}
