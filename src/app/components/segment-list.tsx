import type { Segment } from '@shared/contract'
import { Button } from '@ui-sdk/react/button'
import { sourceHost } from '@/lib/analytics-schema'
import { formatClock } from './audio-player'

export function SegmentList({
	segments,
	activeIndex = -1,
	onSeek,
	onSourceClick,
}: {
	segments: Segment[]
	activeIndex?: number
	onSeek?: (seconds: number, kind?: string) => void
	onSourceClick?: (host: string) => void
}) {
	return (
		<ol className="divide-y divide-line border-b border-line">
			{segments.map((segment, index) => {
				const start = segment.startSeconds
				const isActive = index === activeIndex
				const canSeek = Boolean(onSeek && start !== undefined)

				return (
					<li key={segment.heading} className={isActive ? 'py-4' : 'py-3.5'}>
						<div className="grid grid-cols-[3.75rem_1fr] items-baseline gap-3 sm:grid-cols-[4.25rem_1fr]">
							<div className="font-mono text-xs tabular-nums">
								{canSeek && start !== undefined ? (
									<Button
										type="button"
										data-size="xs"
										data-variant="quiet"
										onClick={() => onSeek?.(start, segment.kind)}
										aria-label={`Jump to ${segment.heading} at ${formatClock(start)}`}
										className={`px-0! font-mono text-xs tabular-nums ${
											isActive ? 'font-semibold! text-add!' : 'text-muted! hover:text-fg!'
										}`}
									>
										{isActive ? `+ ${formatClock(start)}` : formatClock(start)}
									</Button>
								) : (
									<span className={isActive ? 'font-semibold text-add' : 'text-muted'}>
										{String(index + 1).padStart(2, '0')}
									</span>
								)}
							</div>

							<div className="min-w-0">
								{canSeek && start !== undefined ? (
									<Button
										type="button"
										data-row=""
										onClick={() => onSeek?.(start, segment.kind)}
										className={`w-full! justify-start! text-left text-pretty ${
											isActive
												? 'text-base font-semibold tracking-[-0.02em] text-fg sm:text-[1.0625rem]'
												: 'text-[0.9375rem] font-medium text-muted hover:text-fg'
										}`}
									>
										{segment.heading}
									</Button>
								) : (
									<p
										className={`text-pretty ${
											isActive
												? 'text-base font-semibold tracking-[-0.02em] text-fg'
												: 'text-[0.9375rem] font-medium text-fg'
										}`}
									>
										{segment.heading}
									</p>
								)}

								<div
									className={
										isActive ? 'mt-2.5 space-y-1.5 border-l-2 border-add pl-3' : 'mt-1 space-y-1'
									}
								>
									{segment.packages.length > 0 && (
										<p className="font-mono text-xs text-muted">{segment.packages.join(', ')}</p>
									)}
									<ul className="space-y-0.5 text-xs text-muted">
										{segment.sources.map((source) => (
											<li key={source.url}>
												<a
													href={source.url}
													target="_blank"
													rel="noopener noreferrer"
													onClick={() => {
														if (!onSourceClick) return
														const host = sourceHost(source.url)
														if (host) onSourceClick(host)
													}}
													className="break-words underline decoration-line underline-offset-3 hover:text-fg hover:decoration-fg"
												>
													{source.title}
												</a>
											</li>
										))}
									</ul>
								</div>
							</div>
						</div>
					</li>
				)
			})}
		</ol>
	)
}
