'use client'

import { Button } from '@ui-sdk/react/button'
import { Collapsible, CollapsiblePanel } from '@ui-sdk/react/collapsible'
import { Popover, PopoverContent, PopoverTrigger } from '@ui-sdk/react/popover'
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

function feedbackLabel(current: EpisodeFeedbackSnapshot | null): string {
	if (!current) return 'Rate'
	if (current.useful === 'up') return 'Useful'
	if (current.useful === 'down') return 'Not useful'
	return 'Rated'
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
	const [pickerOpen, setPickerOpen] = useState(false)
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

	const hasOlder = activeIndex < episodes.length - 1
	const hasNewer = activeIndex > 0

	function chooseEpisode(id: number, method: 'older' | 'newer' | 'picker') {
		setManual({ id, seenHash: hash })
		setFeedbackState({ episodeId: id, open: false })
		setPickerOpen(false)
		if (id !== active.id) {
			trackEvent('episode_switched', { surface, method })
		}
		if (typeof window !== 'undefined') {
			window.history.replaceState(null, '', `#episode-${id}`)
		}
		stageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
	}

	const feedbackButton = (
		<Button
			type="button"
			data-variant="quiet"
			aria-expanded={feedbackOpen}
			onClick={() => setFeedbackState({ episodeId: active.id, open: !feedbackOpen })}
			className={`h-8! px-2.5! font-mono text-xs ${
				activeFeedback?.useful === 'up'
					? 'bg-add-soft! font-semibold! text-add!'
					: activeFeedback?.useful === 'down'
						? 'bg-del-soft! font-semibold! text-del!'
						: ''
			}`}
		>
			{feedbackLabel(activeFeedback)}
		</Button>
	)

	const feedbackPanel = (
		<Collapsible
			open={feedbackOpen}
			onOpenChange={(open) => setFeedbackState({ episodeId: active.id, open })}
		>
			<CollapsiblePanel className="border-b border-line py-5">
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
	)

	return (
		<article ref={stageRef} id={`episode-${active.id}`} className="scroll-mt-8">
			<header className="mb-6 space-y-3">
				<div className="flex items-center justify-between gap-4">
					{episodes.length > 1 ? (
						<div className="-ml-1.5 flex items-center gap-0.5 font-mono text-xs">
							<Button
								type="button"
								data-variant="quiet"
								disabled={!hasOlder}
								aria-label="Older episode"
								onClick={() => {
									const older = episodes[activeIndex + 1]
									if (older) chooseEpisode(older.id, 'older')
								}}
								className="h-7! w-7! p-0!"
							>
								‹
							</Button>
							<Popover open={pickerOpen} onOpenChange={setPickerOpen}>
								<PopoverTrigger
									render={
										<Button
											type="button"
											data-variant="quiet"
											className="h-7! gap-1.5 px-2! font-mono text-xs font-medium text-fg!"
										/>
									}
								>
									<span>
										{activeIndex === 0
											? `Latest · ${formatDate(active.published_on)}`
											: formatDate(active.published_on)}
									</span>
									<span aria-hidden="true" className="text-[10px] text-muted">
										▾
									</span>
								</PopoverTrigger>
								<PopoverContent
									align="start"
									sideOffset={6}
									className="w-[min(26rem,calc(100vw-2rem))]"
								>
									<ul className="max-h-72 divide-y divide-line overflow-y-auto">
										{episodes.map((episode) => {
											const isCurrent = episode.id === active.id
											return (
												<li key={episode.id}>
													<Button
														type="button"
														data-row=""
														aria-current={isCurrent ? 'true' : undefined}
														onClick={() => chooseEpisode(episode.id, 'picker')}
														className={`grid! grid-cols-[4.5rem_1fr]! items-baseline gap-3 px-3.5! py-3 text-left ${
															isCurrent
																? 'bg-sunken shadow-[inset_2.5px_0_0_var(--add)]'
																: 'hover:bg-sunken/70'
														}`}
													>
														<span
															className={`font-mono text-xs tabular-nums ${
																isCurrent ? 'font-semibold text-add' : 'text-muted'
															}`}
														>
															{formatDate(episode.published_on)}
														</span>
														<span className="text-xs leading-snug font-medium text-fg">
															{episode.title}
														</span>
													</Button>
												</li>
											)
										})}
									</ul>
								</PopoverContent>
							</Popover>
							<Button
								type="button"
								data-variant="quiet"
								disabled={!hasNewer}
								aria-label="Newer episode"
								onClick={() => {
									const newer = episodes[activeIndex - 1]
									if (newer) chooseEpisode(newer.id, 'newer')
								}}
								className="h-7! w-7! p-0!"
							>
								›
							</Button>
						</div>
					) : (
						<p className="font-mono text-xs text-muted tabular-nums">
							{formatDate(active.published_on)}
						</p>
					)}
					<span className="font-mono text-xs text-muted tabular-nums">
						{formatMinutes(active.duration_seconds)}
					</span>
				</div>

				<h2 className="text-2xl font-bold tracking-[-0.04em] text-balance sm:text-[2rem] sm:leading-[1.06]">
					{active.title}
				</h2>
			</header>

			<EpisodePlayback
				key={active.id}
				audioSrc={activeAudio}
				durationSeconds={active.duration_seconds}
				title={active.title}
				segments={active.segments}
				waveform={active.waveform}
				surface={surface}
				playerActions={feedbackButton}
				afterPlayer={activeAudio ? feedbackPanel : undefined}
			/>

			{!activeAudio && (
				<div className="mt-4">
					{feedbackButton}
					{feedbackPanel}
				</div>
			)}
		</article>
	)
}
