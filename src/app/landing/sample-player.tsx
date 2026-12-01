'use client'

import { AudioPlayer } from '@/app/components/audio-player'
import { recordBrowserEvent } from '@/app/components/browser-events'

export function SamplePlayer({
	src,
	durationSeconds,
	seekTarget = null,
}: {
	src: string
	durationSeconds: number
	seekTarget?: { seconds: number; key: number } | null
}) {
	return (
		<AudioPlayer
			src={src}
			durationSeconds={durationSeconds}
			label="Sample episode player"
			onFirstPlay={() => recordBrowserEvent('sample_play')}
			seekTarget={seekTarget}
		/>
	)
}
