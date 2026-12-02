'use client'

import type { TimedChapter } from '@shared/waveform'
import { AudioPlayer } from '@/app/components/audio-player'
import { recordBrowserEvent } from '@/app/components/browser-events'
import { trackEvent } from '@/lib/analytics-client'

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
			onFirstPlay={() => {
				recordBrowserEvent('sample_play')
				trackEvent('episode_played', { surface: 'sample' })
			}}
			onMilestone={(milestone) => trackEvent('episode_milestone', { surface: 'sample', milestone })}
			onSpeedChange={(speed) => trackEvent('player_speed_changed', { surface: 'sample', speed })}
			onScrub={(method) => trackEvent('player_scrubbed', { surface: 'sample', method })}
			onTimeChange={onTimeChange}
			seekTarget={seekTarget}
		/>
	)
}
