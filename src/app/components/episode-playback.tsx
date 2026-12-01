'use client'

import type { Segment } from '@shared/contract'
import { useState } from 'react'
import { AudioPlayer } from './audio-player'
import { SegmentList } from './segment-list'

export function EpisodePlayback({
	audioSrc,
	durationSeconds,
	title,
	summary,
	segments,
}: {
	audioSrc: string | null
	durationSeconds: number
	title: string
	summary: string
	segments: Segment[]
}) {
	const [seekTarget, setSeekTarget] = useState<{ seconds: number; key: number } | null>(null)

	function handleSeek(seconds: number) {
		setSeekTarget((previous) => ({ seconds, key: (previous?.key ?? 0) + 1 }))
	}

	return (
		<>
			{audioSrc && (
				<AudioPlayer
					src={audioSrc}
					durationSeconds={durationSeconds}
					label={`Player for ${title}`}
					seekTarget={seekTarget}
				/>
			)}
			<p className="text-pretty">{summary}</p>
			<SegmentList segments={segments} onSeek={audioSrc ? handleSeek : undefined} />
		</>
	)
}
