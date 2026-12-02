'use client'

import { Button } from '@ui-sdk/react/button'
import { useState } from 'react'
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
	notes: EpisodeNote[]
}

export function EpisodeCard({ card }: { card: EpisodeCardData }) {
	const [seekTarget, setSeekTarget] = useState<{ seconds: number; key: number } | null>(null)
	const playable = card.audioSrc !== null && card.audioSeconds !== null

	function handleSeek(seconds: number, kind: string) {
		setSeekTarget((previous) => ({ seconds, key: (previous?.key ?? 0) + 1 }))
		trackEvent('player_chapter_selected', { surface: 'sample', kind })
	}

	return (
		<article aria-label={card.label} className="rounded-card border border-line bg-surface">
			<header className="space-y-3 p-5 sm:p-7">
				<p className="flex flex-wrap justify-between gap-x-4 font-mono text-xs text-muted">
					<span>{card.label} · two AI hosts · every segment cited</span>
					<span>
						{card.date}
						{!playable && `, ${card.minutes} min`}
					</span>
				</p>
				<h2 className="text-2xl font-semibold tracking-tight text-balance">{card.title}</h2>
				{card.audioSrc !== null && card.audioSeconds !== null && (
					<div className="pt-2">
						<SamplePlayer
							src={card.audioSrc}
							durationSeconds={card.audioSeconds}
							seekTarget={seekTarget}
						/>
					</div>
				)}
			</header>
			<ol>
				{card.notes.map((note) => {
					const start = note.startSeconds
					return (
						<li key={note.heading} className={`${COLUMNS} border-t border-line py-4`}>
							<div className="grid gap-x-6 gap-y-1 px-5 sm:px-7 lg:grid-cols-[5rem_1fr] lg:pr-0">
								<div className="flex items-baseline gap-2 lg:flex-col lg:gap-1">
									<span className="font-mono text-xs leading-6 text-muted">{note.kind}</span>
									{playable && start !== null && (
										<Button
											type="button"
											data-size="xs"
											onClick={() => handleSeek(start, note.kind)}
											aria-label={`Jump to ${note.heading} at ${formatClock(start)}`}
											className="w-fit border-line bg-sunken font-mono text-muted tabular-nums hover:border-edge hover:text-fg"
										>
											{formatClock(start)}
										</Button>
									)}
								</div>
								<div className="space-y-1.5">
									<p className="leading-6 font-medium text-pretty">{note.heading}</p>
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
							<div className="px-5 sm:px-7 lg:pl-0">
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
