'use client'

import type { TimedChapter } from '@shared/waveform'
import { AudioPlayer } from '@/app/components/audio-player'
import { recordBrowserEvent } from '@/app/components/browser-events'

export function SamplePlayer({
	src,
	durationSeconds,
	segments = [],
	waveform = null,
	seekTarget = null,
	onTimeChange,
}: {
	src: string
	durationSeconds: number
	segments?: readonly TimedChapter[]
	waveform?: readonly number[] | null
	seekTarget?: { seconds: number; key: number } | null
	onTimeChange?: (seconds: number) => void
}) {
	return (
		<AudioPlayer
			src={src}
			durationSeconds={durationSeconds}
			label="Sample episode player"
			segments={segments}
			waveform={waveform}
			onFirstPlay={() => recordBrowserEvent('sample_play')}
			onTimeChange={onTimeChange}
			seekTarget={seekTarget}
		/>
	)
}
