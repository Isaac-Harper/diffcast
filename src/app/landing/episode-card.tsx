'use client'

import { activeChapterIndex } from '@shared/waveform'
import { Button } from '@ui-sdk/react/button'
import { useCallback, useState } from 'react'
import { trackEvent } from '@/lib/analytics-client'
import { sourceHost } from '@/lib/analytics-schema'
import { formatClock } from '../components/audio-player'
import { COLUMNS } from '../components/site-chrome'
import { SamplePlayer } from './sample-player'

export type EpisodeNote = {
	kind: string
	heading: string
	topic: string | null
	startSeconds: number | null
	change: { name: string; from: string; to: string } | null
	sources: { title: string; url: string | null }[]
}

export type EpisodeCardData = {
	label: string
	date: string
	minutes: number
	title: string
	audioSrc: string | null
	audioSeconds: number | null
	waveform: readonly number[] | null
	notes: EpisodeNote[]
}

export function EpisodeCard({ card }: { card: EpisodeCardData }) {
	const [seekTarget, setSeekTarget] = useState<{ seconds: number; key: number } | null>(null)
	const [currentTime, setCurrentTime] = useState(0)
	const playable = card.audioSrc !== null && card.audioSeconds !== null

	const handleSeek = useCallback((seconds: number, kind: string) => {
		setSeekTarget((previous) => ({ seconds, key: (previous?.key ?? 0) + 1 }))
		trackEvent('player_chapter_selected', { surface: 'sample', kind })
	}, [])

	const activeIdx = playable ? activeChapterIndex(card.notes, currentTime) : -1

	return (
		<article
			aria-label={card.label}
			className="border-t-[1.5px] border-b border-t-fg border-b-line"
		>
			<header className="space-y-4 py-6 sm:py-7">
				<p className="flex flex-wrap justify-between gap-x-4 font-mono text-xs text-muted">
					<span>{card.label} · every segment cited</span>
					<span className="tabular-nums">
						{card.date} · {card.minutes} min
					</span>
				</p>
				<h2 className="max-w-[26ch] text-2xl font-bold tracking-[-0.04em] text-balance sm:text-[2rem] sm:leading-[1.06]">
					{card.title}
				</h2>
				{card.audioSrc !== null && card.audioSeconds !== null && (
					<div className="pt-2">
						<SamplePlayer
							src={card.audioSrc}
							durationSeconds={card.audioSeconds}
							segments={card.notes}
							waveform={card.waveform}
							seekTarget={seekTarget}
							onTimeChange={setCurrentTime}
						/>
					</div>
				)}
			</header>
			<ol className="divide-y divide-line border-t border-line">
				{card.notes.map((note, index) => {
					const start = note.startSeconds
					const isActive = index === activeIdx
					return (
						<li key={note.heading} className={`${COLUMNS} py-4`}>
							<div className="grid gap-x-5 gap-y-1 lg:grid-cols-[4.75rem_1fr]">
								<div className="flex items-baseline gap-2.5 lg:flex-col lg:gap-0.5">
									{playable && start !== null ? (
										<Button
											type="button"
											data-size="xs"
											data-variant="quiet"
											onClick={() => handleSeek(start, note.kind)}
											aria-label={`Jump to ${note.heading} at ${formatClock(start)}`}
											className={`w-fit px-0! font-mono text-xs tabular-nums ${
												isActive ? 'font-semibold! text-add!' : 'text-muted! hover:text-fg!'
											}`}
										>
											{isActive ? `+ ${formatClock(start)}` : formatClock(start)}
										</Button>
									) : (
										<span className="font-mono text-xs leading-6 text-muted">
											{String(index + 1).padStart(2, '0')}
										</span>
									)}
									<span className="font-mono text-[11px] text-muted">{note.kind}</span>
								</div>
								<div
									className={isActive ? 'space-y-1.5 border-l-2 border-add pl-3' : 'space-y-1.5'}
								>
									{playable && start !== null ? (
										<Button
											type="button"
											data-row=""
											onClick={() => handleSeek(start, note.kind)}
											className={`justify-start! text-left leading-6 text-pretty ${
												isActive ? 'font-semibold text-fg' : 'font-medium text-fg/85 hover:text-fg'
											}`}
										>
											{note.heading}
										</Button>
									) : (
										<p className="leading-6 font-medium text-pretty">{note.heading}</p>
									)}
									{note.topic && <p className="font-mono text-xs text-muted">{note.topic}</p>}
									{note.change && (
										<p className="inline-flex flex-col overflow-hidden rounded-control font-mono text-xs leading-6">
											<del className="flex gap-2 bg-del-soft px-2 text-del no-underline">
												<span aria-hidden="true">-</span>
												{note.change.name} {note.change.from}
											</del>
											<ins className="flex gap-2 bg-add-soft px-2 text-add no-underline">
												<span aria-hidden="true">+</span>
												{note.change.name} {note.change.to}
											</ins>
										</p>
									)}
								</div>
							</div>
							<div>
								<ul className="mt-2 border-t border-line pt-2 text-sm leading-6 text-muted lg:mt-0 lg:border-0 lg:pt-0">
									{note.sources.map((source) => (
										<li key={source.title}>
											{source.url ? (
												<a
													href={source.url}
													rel="noreferrer"
													onClick={() => {
														const host = sourceHost(source.url!)
														if (host) {
															trackEvent('episode_source_clicked', { surface: 'sample', host })
														}
													}}
													className="text-muted underline underline-offset-4 hover:text-fg"
												>
													{source.title}
												</a>
											) : (
												source.title
											)}
										</li>
									))}
								</ul>
							</div>
						</li>
					)
				})}
			</ol>
		</article>
	)
}
