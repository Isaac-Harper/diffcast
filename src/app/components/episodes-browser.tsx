'use client'

import { Button } from '@ui-sdk/react/button'
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible'
import { Separator } from '@ui-sdk/react/separator'
import { useRef, useState, useSyncExternalStore } from 'react'
import { trackEvent } from '@/lib/analytics-client'
import type { ListenerSurface } from '@/lib/analytics-schema'
import type { FeedEpisode, Listened, Useful } from '@/lib/episode-types'
import { formatDate, formatMinutes } from '@/lib/format'
import { FeedbackForm } from './episode-feedback-form'
import { EpisodePlayback } from './episode-playback'
import type { SettingsAction } from './listener-settings'

export interface EpisodeFeedbackSnapshot {
	listened: Listened
	useful: Useful | null
	note: string
}

function subscribeHash(callback: () => void) {
	window.addEventListener('hashchange', callback)
	return () => window.removeEventListener('hashchange', callback)
}

const getHash = () => window.location.hash
const getServerHash = () => ''

function feedbackSummary(current: EpisodeFeedbackSnapshot | null): string {
	if (!current) return 'Rate this episode'
	if (current.useful === 'up') return 'Rated · Useful'
	if (current.useful === 'down') return 'Rated · Not useful'
	if (current.listened === 'yes') return 'Rated · Listened'
	if (current.listened === 'partly') return 'Rated · Partly listened'
	return 'Rated · Skipped'
}

function parseEpisodeHash(hash: string): number | null {
	const match = /^#episode-(\d+)$/.exec(hash)
	if (!match?.[1]) return null
	const id = Number(match[1])
	return Number.isSafeInteger(id) ? id : null
}

export function EpisodesBrowser({
	episodes,
	audioUrls,
	feedbackByEpisode,
	feedbackAction,
	feedbackHidden = {},
	surface = 'account',
	emptyMessage,
}: {
	episodes: readonly FeedEpisode[]
	audioUrls: Readonly<Record<number, string | null>>
	feedbackByEpisode: Readonly<Record<number, EpisodeFeedbackSnapshot>>
	feedbackAction: SettingsAction
	feedbackHidden?: Readonly<Record<string, string>>
	surface?: ListenerSurface
	emptyMessage: string
}) {
	const hash = useSyncExternalStore(subscribeHash, getHash, getServerHash)
	const [manual, setManual] = useState<{ id: number; seenHash: string } | null>(null)
	const [feedbackState, setFeedbackState] = useState<{ episodeId: number; open: boolean } | null>(
		null
	)
	const stageRef = useRef<HTMLElement>(null)

	if (episodes.length === 0) {
		return <p className="py-6 text-sm text-pretty text-muted">{emptyMessage}</p>
	}

	const hashedId = parseEpisodeHash(hash)
	const matchedHashId =
		hashedId !== null && episodes.some((episode) => episode.id === hashedId) ? hashedId : null

	const selectedId =
		manual && manual.seenHash === hash ? manual.id : (matchedHashId ?? episodes[0]!.id)

	const activeIndex = Math.max(
		0,
		episodes.findIndex((episode) => episode.id === selectedId)
	)
	const active = episodes[activeIndex] ?? episodes[0]!
	const activeFeedback = feedbackByEpisode[active.id] ?? null
	const activeAudio = audioUrls[active.id] ?? null
	const feedbackOpen =
		feedbackState && feedbackState.episodeId === active.id
			? feedbackState.open
			: matchedHashId === active.id && (!manual || manual.seenHash !== hash)

	function chooseEpisode(id: number) {
		setManual({ id, seenHash: hash })
		setFeedbackState({ episodeId: id, open: false })
		if (id !== active.id) {
			trackEvent('episode_switched', { surface, method: 'archive' })
		}
		if (typeof window !== 'undefined') {
			window.history.replaceState(null, '', `#episode-${id}`)
		}
		stageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
	}

	return (
		<div className="space-y-8">
			<article ref={stageRef} id={`episode-${active.id}`} className="scroll-mt-8 space-y-5">
				<header className="space-y-1.5">
					<p className="font-mono text-xs text-muted tabular-nums">
						{formatDate(active.published_on)} · {formatMinutes(active.duration_seconds)}
						{activeIndex === 0 && episodes.length > 1 ? ' · Latest' : ''}
					</p>
					<h2 className="text-xl font-semibold tracking-tight text-balance sm:text-2xl">
						{active.title}
					</h2>
				</header>

				<EpisodePlayback
					key={active.id}
					audioSrc={activeAudio}
					durationSeconds={active.duration_seconds}
					title={active.title}
					summary={active.summary}
					segments={active.segments}
					surface={surface}
				/>

				<Separator decorative />

				<Collapsible
					open={feedbackOpen}
					onOpenChange={(open) => setFeedbackState({ episodeId: active.id, open })}
				>
					<CollapsibleTrigger data-row="">
						<span className={activeFeedback ? 'font-medium text-fg' : 'font-normal text-muted'}>
							{feedbackSummary(activeFeedback)}
						</span>
					</CollapsibleTrigger>
					<CollapsiblePanel className="pt-4">
						<FeedbackForm
							key={active.id}
							action={feedbackAction}
							hidden={feedbackHidden}
							episodeId={active.id}
							episodeDate={formatDate(active.published_on)}
							current={activeFeedback}
							trackClientSurface={surface === 'listener_page' ? 'listener_page' : undefined}
							borderless
						/>
					</CollapsiblePanel>
				</Collapsible>
			</article>

			{episodes.length > 1 && (
				<>
					<Separator decorative />
					<section aria-labelledby="archive-heading" className="space-y-3">
						<h3 id="archive-heading" className="font-mono text-xs text-muted">
							All episodes
						</h3>
						<ul className="divide-y divide-line border-t border-line">
							{episodes.map((episode) => {
								const isCurrent = episode.id === active.id
								return (
									<li key={episode.id}>
										<Button
											type="button"
											data-row=""
											aria-current={isCurrent ? 'true' : undefined}
											onClick={() => chooseEpisode(episode.id)}
											className={`min-h-12 gap-4 py-3 ${
												isCurrent ? 'font-medium text-fg' : 'text-muted'
											}`}
										>
											<span className="flex min-w-0 items-baseline gap-2.5">
												<span
													aria-hidden="true"
													className={`inline-block size-1.5 shrink-0 translate-y-[-1px] rounded-full ${
														isCurrent ? 'bg-fg' : 'bg-transparent'
													}`}
												/>
												<span className="truncate text-sm">{episode.title}</span>
											</span>
											<span className="shrink-0 font-mono text-xs text-muted tabular-nums">
												{formatDate(episode.published_on)} ·{' '}
												{formatMinutes(episode.duration_seconds)}
											</span>
										</Button>
									</li>
								)
							})}
						</ul>
					</section>
				</>
			)}
		</div>
	)
}
