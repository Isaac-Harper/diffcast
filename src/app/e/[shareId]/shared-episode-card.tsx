'use client'

import { Button } from '@ui-sdk/react/button'
import { useState } from 'react'
import { AudioPlayer, formatClock } from '@/app/components/audio-player'
import { COLUMNS } from '@/app/components/site-chrome'
import type { SharedEpisode } from '@/lib/episode-share'

export function SharedEpisodeCard({
	episode,
	date,
	audioSrc,
}: {
	episode: SharedEpisode
	date: string
	audioSrc: string
}) {
	const [seekTarget, setSeekTarget] = useState<{ seconds: number; key: number } | null>(null)

	function handleSeek(seconds: number) {
		setSeekTarget((previous) => ({ seconds, key: (previous?.key ?? 0) + 1 }))
	}

	return (
		<article aria-labelledby="episode-title" className="rounded-card border border-line bg-surface">
			<header className="space-y-3 p-5 sm:p-7">
				<p className="flex flex-wrap justify-between gap-x-4 font-mono text-xs text-muted">
					<span>Episode · two AI hosts · every segment cited</span>
					<span>{date}</span>
				</p>
				<h1 id="episode-title" className="text-2xl font-semibold tracking-tight text-balance">
					{episode.title}
				</h1>
				<div className="pt-2">
					<AudioPlayer
						src={audioSrc}
						durationSeconds={episode.durationSeconds}
						label={`Player for ${episode.title}`}
						seekTarget={seekTarget}
					/>
				</div>
				<p className="max-w-[72ch] pt-2 leading-7 text-pretty text-muted">{episode.summary}</p>
			</header>
			<ol>
				{episode.notes.map((note, index) => {
					const start = note.startSeconds
					return (
						<li key={`${index}:${note.heading}`} className={`${COLUMNS} border-t border-line py-4`}>
							<div className="grid gap-x-6 gap-y-1 px-5 sm:px-7 lg:grid-cols-[5rem_1fr] lg:pr-0">
								<div className="flex items-baseline gap-2 lg:flex-col lg:gap-1">
									<span className="font-mono text-xs leading-6 text-muted">{note.kind}</span>
									{start !== null && (
										<Button
											type="button"
											data-size="xs"
											onClick={() => handleSeek(start)}
											aria-label={`Jump to ${note.heading} at ${formatClock(start)}`}
											className="w-fit border-line bg-sunken font-mono text-muted tabular-nums hover:border-edge hover:text-fg"
										>
											{formatClock(start)}
										</Button>
									)}
								</div>
								<p className="leading-6 font-medium text-pretty">{note.heading}</p>
							</div>
							{note.sources.length > 0 && (
								<div className="px-5 sm:px-7 lg:pl-0">
									<ul className="mt-2 border-t border-line pt-2 text-sm leading-6 text-muted lg:mt-0 lg:border-0 lg:pt-0">
										{note.sources.map((source, sourceIndex) => (
											<li key={`${sourceIndex}:${source.url}`}>
												<a
													href={source.url}
													rel="noreferrer"
													className="text-muted underline underline-offset-4 hover:text-fg"
												>
													{source.title}
												</a>
											</li>
										))}
									</ul>
								</div>
							)}
						</li>
					)
				})}
			</ol>
		</article>
	)
}
