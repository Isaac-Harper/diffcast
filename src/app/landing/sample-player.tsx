'use client'

import { AudioPlayer } from '@/app/components/audio-player'
import { recordBrowserEvent } from '@/app/components/browser-events'
import { trackEvent } from '@/lib/analytics-client'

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
			onFirstPlay={() => {
				recordBrowserEvent('sample_play')
				trackEvent('episode_played', { surface: 'sample' })
			}}
			onMilestone={(milestone) => trackEvent('episode_milestone', { surface: 'sample', milestone })}
			onScrub={() => trackEvent('player_scrubbed', { surface: 'sample', method: 'slider' })}
			seekTarget={seekTarget}
		/>
	)
}
