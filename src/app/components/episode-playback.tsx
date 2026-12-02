'use client'

import type { Segment } from '@shared/contract'
import { activeChapterIndex } from '@shared/waveform'
import type { ReactNode } from 'react'
import { useCallback, useState } from 'react'
import { AudioPlayer } from './audio-player'
import { SegmentList } from './segment-list'

export function EpisodePlayback({
	audioSrc,
	durationSeconds,
	title,
	segments,
	waveform = null,
	playerActions,
	afterPlayer,
}: {
	audioSrc: string | null
	durationSeconds: number
	title: string
	segments: Segment[]
	waveform?: readonly number[] | null
	playerActions?: ReactNode
	afterPlayer?: ReactNode
}) {
	const [seekTarget, setSeekTarget] = useState<{ seconds: number; key: number } | null>(null)
	const [currentTime, setCurrentTime] = useState(0)

	const handleSeek = useCallback((seconds: number) => {
		setSeekTarget((previous) => ({ seconds, key: (previous?.key ?? 0) + 1 }))
	}, [])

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
					onTimeChange={setCurrentTime}
					actions={playerActions}
				/>
			)}
			{afterPlayer}
			<SegmentList
				segments={segments}
				activeIndex={activeIdx}
				onSeek={audioSrc ? handleSeek : undefined}
			/>
		</div>
	)
}
