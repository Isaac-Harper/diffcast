'use client'

import { AudioPlayer } from '@/app/components/audio-player'
import { recordBrowserEvent } from '@/app/components/browser-events'

export function SamplePlayer({ src, durationSeconds }: { src: string; durationSeconds: number }) {
	return (
		<AudioPlayer
			src={src}
			durationSeconds={durationSeconds}
			label="Sample episode player"
			onFirstPlay={() => recordBrowserEvent('sample_play')}
		/>
	)
}
