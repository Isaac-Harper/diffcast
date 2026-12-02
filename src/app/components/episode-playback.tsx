'use client'

import type { Segment } from '@shared/contract'
import { useState } from 'react'
import { trackEvent } from '@/lib/analytics-client'
import type { ListenerSurface } from '@/lib/analytics-schema'
import { AudioPlayer } from './audio-player'
import { SegmentList } from './segment-list'

export function EpisodePlayback({
	audioSrc,
	durationSeconds,
	title,
	summary,
	segments,
	surface = 'account',
}: {
	audioSrc: string | null
	durationSeconds: number
	title: string
	summary: string
	segments: Segment[]
	surface?: ListenerSurface
}) {
	const [seekTarget, setSeekTarget] = useState<{ seconds: number; key: number } | null>(null)

	function handleSeek(seconds: number, kind?: string) {
		setSeekTarget((previous) => ({ seconds, key: (previous?.key ?? 0) + 1 }))
		if (kind) trackEvent('player_chapter_selected', { surface, kind })
	}

	return (
		<>
			{audioSrc && (
				<AudioPlayer
					src={audioSrc}
					durationSeconds={durationSeconds}
					label={`Player for ${title}`}
					onFirstPlay={() => trackEvent('episode_played', { surface })}
					onMilestone={(milestone) => trackEvent('episode_milestone', { surface, milestone })}
					onScrub={() => trackEvent('player_scrubbed', { surface, method: 'slider' })}
					seekTarget={seekTarget}
					className="bg-surface"
				/>
			)}
			<p className="text-sm leading-relaxed text-pretty text-muted sm:text-base">{summary}</p>
			<SegmentList
				segments={segments}
				onSeek={audioSrc ? handleSeek : undefined}
				onSourceClick={(host) => trackEvent('episode_source_clicked', { surface, host })}
			/>
		</>
	)
}
