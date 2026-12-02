'use client'

import type { Segment } from '@shared/contract'
import { activeChapterIndex } from '@shared/waveform'
import type { ReactNode } from 'react'
import { useCallback, useState } from 'react'
import { trackEvent } from '@/lib/analytics-client'
import type { ListenerSurface } from '@/lib/analytics-schema'
import { AudioPlayer } from './audio-player'
import { SegmentList } from './segment-list'

export function EpisodePlayback({
	audioSrc,
	durationSeconds,
	title,
	segments,
	waveform = null,
	surface = 'account',
	playerActions,
	afterPlayer,
}: {
	audioSrc: string | null
	durationSeconds: number
	title: string
	segments: Segment[]
	waveform?: readonly number[] | null
	surface?: ListenerSurface
	playerActions?: ReactNode
	afterPlayer?: ReactNode
}) {
	const [seekTarget, setSeekTarget] = useState<{ seconds: number; key: number } | null>(null)
	const [currentTime, setCurrentTime] = useState(0)

	const handleSeek = useCallback(
		(seconds: number, kind?: string) => {
			setSeekTarget((previous) => ({ seconds, key: (previous?.key ?? 0) + 1 }))
			if (kind) trackEvent('player_chapter_selected', { surface, kind })
		},
		[surface]
	)

	const activeIdx = audioSrc ? activeChapterIndex(segments, currentTime) : -1

	return (
		<div>
			{audioSrc && (
				<AudioPlayer
					src={audioSrc}
					durationSeconds={durationSeconds}
					label={`Player for ${title}`}
					segments={segments}
					waveform={waveform}
					seekTarget={seekTarget}
					onFirstPlay={() => trackEvent('episode_played', { surface })}
					onMilestone={(milestone) => trackEvent('episode_milestone', { surface, milestone })}
					onSpeedChange={(speed) => trackEvent('player_speed_changed', { surface, speed })}
					onScrub={(method) => trackEvent('player_scrubbed', { surface, method })}
					onTimeChange={setCurrentTime}
					actions={playerActions}
				/>
			)}
			{afterPlayer}
			<SegmentList
				segments={segments}
				activeIndex={activeIdx}
				onSeek={audioSrc ? handleSeek : undefined}
				onSourceClick={(host) => trackEvent('episode_source_clicked', { surface, host })}
			/>
		</div>
	)
}
