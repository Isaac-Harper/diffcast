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
import { useEffect, useRef, useState } from 'react'
import type { PlaybackMilestone } from '@/lib/analytics-schema'

type Status = 'ready' | 'loading' | 'failed'

const MESSAGE: Record<Status, string> = { ready: '', loading: 'Loading', failed: 'Could not play' }
const MILESTONES: readonly PlaybackMilestone[] = [25, 50, 75, 100]

export function formatClock(seconds: number): string {
	const whole = Math.max(0, Math.floor(seconds))
	return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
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

export function AudioPlayer({
	src,
	durationSeconds,
	label = 'Episode player',
	onFirstPlay,
	onMilestone,
	onScrub,
	seekTarget = null,
	className,
}: {
	src: string
	durationSeconds: number
	label?: string
	onFirstPlay?: () => void
	onMilestone?: (milestone: PlaybackMilestone) => void
	onScrub?: () => void
	seekTarget?: { seconds: number; key: number } | null
	className?: string
}) {
	const audio = useRef<HTMLAudioElement>(null)
	const playRecorded = useRef(false)
	const milestonesRecorded = useRef<Set<PlaybackMilestone>>(new Set())
	const scrubRecorded = useRef(false)
	const dragging = useRef(false)
	const pendingSeek = useRef<number | null>(null)
	const [playing, setPlaying] = useState(false)
	const [status, setStatus] = useState<Status>('ready')
	const [position, setPosition] = useState(0)
	const total = Math.max(1, Math.floor(durationSeconds))

	function element(): HTMLAudioElement {
		if (!audio.current) throw new Error('The audio element is not mounted')
		return audio.current
	}

	function playAudio() {
		element()
			.play()
			.catch((error: unknown) => {
				if (error instanceof DOMException && error.name === 'AbortError') return
				setStatus('failed')
			})
	}

	function toggle() {
		if (!element().paused) {
			element().pause()
			return
		}
		playAudio()
	}

	function seek(seconds: number) {
		const clamped = Math.max(0, Math.min(total, Math.floor(seconds)))
		if (element().readyState === HTMLMediaElement.HAVE_NOTHING) pendingSeek.current = clamped
		else element().currentTime = clamped
	}

	useEffect(() => {
		if (!seekTarget || !audio.current) return
		const clamped = Math.max(0, Math.min(total, Math.floor(seekTarget.seconds)))
		if (audio.current.readyState === HTMLMediaElement.HAVE_NOTHING) pendingSeek.current = clamped
		else audio.current.currentTime = clamped
		audio.current.play().catch((error: unknown) => {
			if (error instanceof DOMException && error.name === 'AbortError') return
			setStatus('failed')
		})
	}, [seekTarget, total])

	function change(seconds: number, details: SliderValueChangeDetails) {
		setPosition(seconds)
		if (details.reason === 'drag') dragging.current = true
		else seek(seconds)
	}

	function checkMilestones(seconds: number) {
		if (!onMilestone || total <= 0) return
		const percent = (seconds / total) * 100
		for (const milestone of MILESTONES) {
			if (percent >= milestone && !milestonesRecorded.current.has(milestone)) {
				milestonesRecorded.current.add(milestone)
				onMilestone(milestone)
			}
		}
	}

	function commit(seconds: number) {
		dragging.current = false
		if (!scrubRecorded.current) {
			scrubRecorded.current = true
			onScrub?.()
		}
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
			aria-label={label}
			aria-busy={status === 'loading'}
			className={`flex items-center gap-4 rounded-card border border-line py-2 pr-4 pl-2 ${className ?? 'bg-bg'}`}
		>
			<audio
				ref={audio}
				preload="none"
				src={src}
				onPlay={() => {
					setPlaying(true)
					if (playRecorded.current) return
					playRecorded.current = true
					onFirstPlay?.()
				}}
				onPause={() => setPlaying(false)}
				onWaiting={() => setStatus('loading')}
				onPlaying={() => setStatus('ready')}
				onError={() => setStatus('failed')}
				onLoadedMetadata={loaded}
				onSeeked={(event) => {
					if (!dragging.current) setPosition(Math.floor(event.currentTarget.currentTime))
				}}
				onTimeUpdate={(event) => {
					if (!dragging.current) {
						const sec = Math.floor(event.currentTarget.currentTime)
						setPosition(sec)
						checkMilestones(sec)
					}
				}}
				onEnded={() => {
					setPlaying(false)
					checkMilestones(total)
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
						<span className="max-[359px]:hidden">{formatClock(position)} / </span>
						{formatClock(total)}
					</span>
				)}
			</span>
		</div>
	)
}
