'use client'

import { Button } from '@ui-sdk/react/button'
import {
	Slider,
	SliderControl,
	SliderIndicator,
	SliderThumb,
	SliderTrack,
} from '@ui-sdk/react/slider'
import { useRef, useState } from 'react'

function clock(seconds: number): string {
	const whole = Math.floor(seconds)
	return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

export function SamplePlayer({ src, durationSeconds }: { src: string; durationSeconds: number }) {
	const audio = useRef<HTMLAudioElement>(null)
	const [playing, setPlaying] = useState(false)
	const [failed, setFailed] = useState(false)
	const [position, setPosition] = useState(0)

	function element(): HTMLAudioElement {
		if (!audio.current) throw new Error('The sample audio element is not mounted')
		return audio.current
	}

	function toggle() {
		if (element().paused)
			element()
				.play()
				.catch(() => setFailed(true))
		else element().pause()
	}

	function seek(seconds: number) {
		element().currentTime = seconds
		setPosition(seconds)
	}

	return (
		<div
			role="group"
			aria-label="Sample episode player"
			className="flex items-center gap-4 rounded-card border border-line bg-bg py-2 pr-4 pl-2"
		>
			<audio
				ref={audio}
				preload="none"
				src={src}
				onPlay={() => setPlaying(true)}
				onPause={() => setPlaying(false)}
				onTimeUpdate={(event) => setPosition(event.currentTarget.currentTime)}
			/>
			<Button data-variant="solid" className="w-[4.5rem] shrink-0 font-mono" onClick={toggle}>
				{playing ? 'Pause' : 'Play'}
			</Button>
			<Slider
				value={position}
				onValueChange={seek}
				min={0}
				max={durationSeconds}
				step={1}
				largeStep={30}
				format={{ style: 'unit', unit: 'second', unitDisplay: 'long' }}
				className="min-w-0 flex-1"
			>
				<SliderControl>
					<SliderTrack className="h-px bg-edge">
						<SliderIndicator className="bg-fg" />
						<SliderThumb aria-label="Position" className="size-3 border-fg bg-fg" />
					</SliderTrack>
				</SliderControl>
			</Slider>
			<span
				role={failed ? 'alert' : undefined}
				className="shrink-0 font-mono text-xs text-muted tabular-nums"
			>
				{failed ? 'Could not play' : `${clock(position)} / ${clock(durationSeconds)}`}
			</span>
		</div>
	)
}
