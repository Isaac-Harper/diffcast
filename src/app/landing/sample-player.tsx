'use client'

import { Button } from '@ui-sdk/react/button'
import {
	Slider,
	SliderControl,
	SliderIndicator,
	SliderThumb,
	SliderTrack,
} from '@ui-sdk/react/slider'
import type { SliderValueChangeDetails } from '@ui-sdk/react/slider'
import { useRef, useState } from 'react'
import { recordBrowserEvent } from '@/app/components/browser-events'

type Status = 'ready' | 'loading' | 'failed'

const MESSAGE: Record<Status, string> = { ready: '', loading: 'Loading', failed: 'Could not play' }

function clock(seconds: number): string {
	return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function count(amount: number, unit: string): string {
	return `${amount} ${unit}${amount === 1 ? '' : 's'}`
}

function spoken(seconds: number): string {
	const minutes = Math.floor(seconds / 60)
	const rest = seconds % 60
	if (minutes === 0) return count(rest, 'second')
	if (rest === 0) return count(minutes, 'minute')
	return `${count(minutes, 'minute')} ${count(rest, 'second')}`
}

export function SamplePlayer({ src, durationSeconds }: { src: string; durationSeconds: number }) {
	const audio = useRef<HTMLAudioElement>(null)
	const playRecorded = useRef(false)
	const dragging = useRef(false)
	const pendingSeek = useRef<number | null>(null)
	const [playing, setPlaying] = useState(false)
	const [status, setStatus] = useState<Status>('ready')
	const [position, setPosition] = useState(0)
	const total = Math.floor(durationSeconds)

	function element(): HTMLAudioElement {
		if (!audio.current) throw new Error('The sample audio element is not mounted')
		return audio.current
	}

	function toggle() {
		if (!element().paused) {
			element().pause()
			return
		}
		element()
			.play()
			.catch((error: unknown) => {
				if (error instanceof DOMException && error.name === 'AbortError') return
				setStatus('failed')
			})
	}

	function seek(seconds: number) {
		if (element().readyState === HTMLMediaElement.HAVE_NOTHING) pendingSeek.current = seconds
		else element().currentTime = seconds
	}

	function change(seconds: number, details: SliderValueChangeDetails) {
		setPosition(seconds)
		if (details.reason === 'drag') dragging.current = true
		else seek(seconds)
	}

	function commit(seconds: number) {
		dragging.current = false
		seek(seconds)
	}

	function loaded() {
		if (pendingSeek.current === null) return
		element().currentTime = pendingSeek.current
		pendingSeek.current = null
	}

	return (
		<div
			role="group"
			aria-label="Sample episode player"
			aria-busy={status === 'loading'}
			className="flex items-center gap-4 rounded-card border border-line bg-bg py-2 pr-4 pl-2"
		>
			<audio
				ref={audio}
				preload="none"
				src={src}
				onPlay={() => {
					setPlaying(true)
					if (playRecorded.current) return
					playRecorded.current = true
					recordBrowserEvent('sample_play')
				}}
				onPause={() => setPlaying(false)}
				onWaiting={() => setStatus('loading')}
				onPlaying={() => setStatus('ready')}
				onError={() => setStatus('failed')}
				onLoadedMetadata={loaded}
				onTimeUpdate={(event) => {
					if (!dragging.current) setPosition(Math.floor(event.currentTarget.currentTime))
				}}
			/>
			<Button data-variant="solid" className="w-[4.5rem] shrink-0 font-mono" onClick={toggle}>
				{playing ? 'Pause' : 'Play'}
			</Button>
			<Slider
				value={position}
				onValueChange={change}
				onValueCommit={commit}
				min={0}
				max={total}
				step={1}
				largeStep={30}
				format={(seconds) => `${spoken(seconds)} of ${spoken(total)}`}
				className="min-w-0 flex-1"
			>
				<SliderControl className="h-6 pointer-coarse:h-11">
					<SliderTrack className="h-px bg-edge">
						<SliderIndicator className="bg-fg" />
						<SliderThumb
							aria-label="Position"
							className="size-3 border-fg bg-fg has-focus-visible:outline-offset-2"
						/>
					</SliderTrack>
				</SliderControl>
			</Slider>
			<span className="shrink-0 font-mono text-xs text-muted tabular-nums">
				<span role="status">{MESSAGE[status]}</span>
				{status === 'ready' && (
					<span>
						<span className="max-[359px]:hidden">{clock(position)} / </span>
						{clock(total)}
					</span>
				)}
			</span>
		</div>
	)
}
