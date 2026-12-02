'use client'

import { activeChapterIndex, computeWaveformPeaks, WAVEFORM_BUCKETS } from '@shared/waveform'
import type { TimedChapter } from '@shared/waveform'
import { Button } from '@ui-sdk/react/button'
import {
	Slider,
	SliderControl,
	SliderIndicator,
	SliderThumb,
	SliderTrack,
} from '@ui-sdk/react/slider'
import type { SliderValueChangeDetails } from '@ui-sdk/react/slider'
import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import type { PlaybackMilestone } from '@/lib/analytics-schema'

type Status = 'ready' | 'loading' | 'failed'

const MESSAGE: Record<Status, string> = { ready: '', loading: 'Loading', failed: 'Could not play' }
const SPEEDS = [1, 1.25, 1.5, 2] as const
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

function readToken(element: Element, name: string, fallback: string): string {
	const value = getComputedStyle(element).getPropertyValue(name).trim()
	return value || fallback
}

export function AudioPlayer({
	src,
	durationSeconds,
	label = 'Episode player',
	segments = [],
	waveform = null,
	onFirstPlay,
	onMilestone,
	onSpeedChange,
	onScrub,
	onTimeChange,
	seekTarget = null,
	actions,
	className,
}: {
	src: string
	durationSeconds: number
	label?: string
	segments?: readonly TimedChapter[]
	waveform?: readonly number[] | null
	onFirstPlay?: () => void
	onMilestone?: (milestone: PlaybackMilestone) => void
	onSpeedChange?: (speed: number) => void
	onScrub?: (method: 'loupe' | 'slider' | 'skip') => void
	onTimeChange?: (seconds: number) => void
	seekTarget?: { seconds: number; key: number } | null
	actions?: ReactNode
	className?: string
}) {
	const audio = useRef<HTMLAudioElement>(null)
	const stageRef = useRef<HTMLDivElement>(null)
	const canvasRef = useRef<HTMLCanvasElement>(null)
	const loupeRef = useRef<HTMLDivElement>(null)
	const playRecorded = useRef(false)
	const milestonesRecorded = useRef<Set<PlaybackMilestone>>(new Set())
	const scrubsRecorded = useRef<Set<'loupe' | 'slider' | 'skip'>>(new Set())
	const dragging = useRef(false)
	const pendingSeek = useRef<number | null>(null)
	const decodedSrc = useRef<string | null>(null)

	const [playing, setPlaying] = useState(false)
	const [status, setStatus] = useState<Status>('ready')
	const [position, setPosition] = useState(0)
	const [speedIndex, setSpeedIndex] = useState(0)
	const [hoverFraction, setHoverFraction] = useState<number | null>(null)
	const [decodedPeaks, setDecodedPeaks] = useState<number[] | null>(null)

	const total = Math.max(1, Math.floor(durationSeconds))
	const activePeaks = waveform && waveform.length >= 16 ? waveform : decodedPeaks
	const speed = SPEEDS[speedIndex] ?? 1

	const motionRef = useRef({
		loupeFraction: 0,
		velocity: 0,
	})

	const stateRef = useRef({
		position: 0,
		hoverFraction: null as number | null,
		playing: false,
		peaks: activePeaks,
		segments,
		total,
	})
	useEffect(() => {
		stateRef.current = {
			position,
			hoverFraction,
			playing,
			peaks: activePeaks,
			segments,
			total,
		}
	}, [position, hoverFraction, playing, activePeaks, segments, total])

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
		setPosition(clamped)
		onTimeChange?.(clamped)
		if (element().readyState === HTMLMediaElement.HAVE_NOTHING) pendingSeek.current = clamped
		else element().currentTime = clamped
	}

	function recordScrub(method: 'loupe' | 'slider' | 'skip') {
		if (scrubsRecorded.current.has(method)) return
		scrubsRecorded.current.add(method)
		onScrub?.(method)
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

	function skip(delta: number) {
		recordScrub('skip')
		seek(position + delta)
	}

	function cycleSpeed() {
		const nextIndex = (speedIndex + 1) % SPEEDS.length
		const nextSpeed = SPEEDS[nextIndex] ?? 1
		setSpeedIndex(nextIndex)
		if (audio.current) audio.current.playbackRate = nextSpeed
		onSpeedChange?.(nextSpeed)
	}

	useEffect(() => {
		if (!seekTarget || !audio.current) return
		const clamped = Math.max(0, Math.min(total, Math.floor(seekTarget.seconds)))
		setPosition(clamped)
		onTimeChange?.(clamped)
		if (audio.current.readyState === HTMLMediaElement.HAVE_NOTHING) pendingSeek.current = clamped
		else audio.current.currentTime = clamped
		audio.current.play().catch((error: unknown) => {
			if (error instanceof DOMException && error.name === 'AbortError') return
			setStatus('failed')
		})
	}, [seekTarget, total, onTimeChange])

	useEffect(() => {
		if (waveform && waveform.length >= 16) return
		if (!playing || decodedSrc.current === src) return
		decodedSrc.current = src
		const controller = new AbortController()
		void (async () => {
			try {
				const response = await fetch(src, { signal: controller.signal })
				if (!response.ok) return
				const buffer = await response.arrayBuffer()
				const AudioCtor =
					window.AudioContext ||
					(window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
				if (!AudioCtor) return
				const context = new AudioCtor()
				try {
					const decoded = await context.decodeAudioData(buffer.slice(0))
					setDecodedPeaks(computeWaveformPeaks(decoded.getChannelData(0), WAVEFORM_BUCKETS))
				} finally {
					await context.close()
				}
			} catch {
				// Cross-origin blob without CORS or aborted fetch; chapter track renders cleanly without peaks.
			}
		})()
		return () => controller.abort()
	}, [playing, src, waveform])

	useEffect(() => {
		let frameId = 0
		const reduceMotion =
			typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

		function draw() {
			const canvas = canvasRef.current
			const stage = stageRef.current
			if (canvas && stage) {
				const rect = stage.getBoundingClientRect()
				const width = rect.width
				const height = rect.height
				if (width > 0 && height > 0) {
					const dpr = window.devicePixelRatio || 1
					const targetW = Math.round(width * dpr)
					const targetH = Math.round(height * dpr)
					if (canvas.width !== targetW || canvas.height !== targetH) {
						canvas.width = targetW
						canvas.height = targetH
					}
					const ctx = canvas.getContext('2d')
					if (ctx) {
						ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
						ctx.clearRect(0, 0, width, height)

						const {
							position: curPos,
							hoverFraction: curHover,
							peaks,
							segments: curSegs,
							total: curTotal,
						} = stateRef.current
						const playedFraction = Math.max(0, Math.min(1, curPos / curTotal))
						const targetFraction = curHover ?? playedFraction

						const motion = motionRef.current
						const previous = motion.loupeFraction
						if (reduceMotion) {
							motion.loupeFraction = targetFraction
							motion.velocity = 0
						} else {
							motion.loupeFraction += (targetFraction - motion.loupeFraction) * 0.24
							const instantVelocity = (motion.loupeFraction - previous) * 60
							motion.velocity += (instantVelocity - motion.velocity) * 0.22
						}

						const loupe = loupeRef.current
						if (loupe) {
							const loupeWidth = Math.min(160, Math.max(116, width * 0.22))
							const halfFrac = loupeWidth / 2 / width
							const clamped = Math.max(halfFrac, Math.min(1 - halfFrac, motion.loupeFraction))
							const tilt = reduceMotion ? 0 : Math.max(-2.6, Math.min(2.6, motion.velocity * 1.3))
							loupe.style.width = `${Math.round(loupeWidth)}px`
							loupe.style.left = `${clamped * 100}%`
							loupe.style.transform = `translateX(-50%) rotate(${tilt.toFixed(2)}deg)`
						}

						const fg = readToken(stage, '--fg', '#09090b')
						const add = readToken(stage, '--add', '#0fa958')
						const line = readToken(stage, '--line', '#e4e4e7')
						const edge = readToken(stage, '--edge', '#a1a1aa')
						const midY = height * 0.52

						ctx.strokeStyle = line
						ctx.lineWidth = 1
						ctx.beginPath()
						ctx.moveTo(0, midY)
						ctx.lineTo(width, midY)
						ctx.stroke()

						for (const segment of curSegs) {
							if (typeof segment.startSeconds !== 'number' || segment.startSeconds <= 0) continue
							const sx = (segment.startSeconds / curTotal) * width
							ctx.strokeStyle = line
							ctx.lineWidth = 1
							ctx.beginPath()
							ctx.moveTo(sx, 0)
							ctx.lineTo(sx, height)
							ctx.stroke()
							ctx.fillStyle = edge
							ctx.fillRect(sx - 0.75, 0, 1.5, 7)
						}

						if (peaks && peaks.length > 0) {
							const countBars = peaks.length
							const step = width / countBars
							const barWidth = Math.max(1.5, Math.min(3, step * 0.52))
							const loupeCenter = motion.loupeFraction
							const loupeHalf = Math.min(0.11, 78 / width)

							for (let i = 0; i < countBars; i += 1) {
								const barFraction = (i + 0.5) / countBars
								const amp = Math.max(0.06, (peaks[i] ?? 0) / 100)
								const dist = Math.abs(barFraction - loupeCenter)
								const inLens = dist < loupeHalf
								const lensFactor = inLens
									? 1 + 0.55 * Math.cos((dist / loupeHalf) * (Math.PI / 2))
									: 1
								const barHeight = Math.min(height * 0.76, amp * height * 0.44 * lensFactor)
								const x = i * step + (step - barWidth) / 2
								const played = barFraction <= playedFraction

								ctx.fillStyle = played ? add : inLens ? fg : edge
								ctx.globalAlpha = played ? (inLens ? 1 : 0.88) : inLens ? 0.58 : 0.34
								ctx.fillRect(x, midY - barHeight / 2, barWidth, barHeight)
							}
							ctx.globalAlpha = 1
						} else {
							const playedWidth = playedFraction * width
							ctx.fillStyle = add
							ctx.fillRect(0, midY - 1.5, playedWidth, 3)
						}

						const playheadX = playedFraction * width
						ctx.strokeStyle = fg
						ctx.lineWidth = 1.5
						ctx.beginPath()
						ctx.moveTo(playheadX, 0)
						ctx.lineTo(playheadX, height)
						ctx.stroke()
					}
				}
			}
			frameId = window.requestAnimationFrame(draw)
		}

		frameId = window.requestAnimationFrame(draw)
		return () => window.cancelAnimationFrame(frameId)
	}, [])

	function change(seconds: number, details: SliderValueChangeDetails) {
		setPosition(seconds)
		onTimeChange?.(seconds)
		if (details.reason === 'drag') dragging.current = true
		else seek(seconds)
	}

	function commit(seconds: number) {
		dragging.current = false
		recordScrub('slider')
		seek(seconds)
	}

	function loaded() {
		if (audio.current) audio.current.playbackRate = speed
		if (pendingSeek.current === null) return
		element().currentTime = pendingSeek.current
		pendingSeek.current = null
	}

	function fractionFromPointer(clientX: number): number {
		const rect = stageRef.current?.getBoundingClientRect()
		if (!rect || rect.width <= 0) return 0
		return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
	}

	const focusFraction = hoverFraction ?? Math.max(0, Math.min(1, position / total))
	const focusSeconds = Math.round(focusFraction * total)
	const focusChapterIdx = activeChapterIndex(segments, focusSeconds)
	const focusChapter = focusChapterIdx >= 0 ? segments[focusChapterIdx] : null

	return (
		<div role="group" aria-label={label} aria-busy={status === 'loading'} className={className}>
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
					if (!dragging.current) {
						const sec = Math.floor(event.currentTarget.currentTime)
						setPosition(sec)
						onTimeChange?.(sec)
					}
				}}
				onTimeUpdate={(event) => {
					if (!dragging.current) {
						const sec = Math.floor(event.currentTarget.currentTime)
						setPosition(sec)
						onTimeChange?.(sec)
						checkMilestones(sec)
					}
				}}
				onEnded={() => {
					setPlaying(false)
					checkMilestones(total)
				}}
			/>

			<div
				ref={stageRef}
				className="relative h-28 touch-none border-t-[1.5px] border-b border-t-fg border-b-line select-none sm:h-32"
				onPointerMove={(event) => {
					const fraction = fractionFromPointer(event.clientX)
					setHoverFraction(fraction)
					if (dragging.current) seek(Math.round(fraction * total))
				}}
				onPointerLeave={() => {
					if (!dragging.current) setHoverFraction(null)
				}}
				onPointerDown={(event) => {
					dragging.current = true
					event.currentTarget.setPointerCapture(event.pointerId)
					const fraction = fractionFromPointer(event.clientX)
					setHoverFraction(fraction)
					seek(Math.round(fraction * total))
				}}
				onPointerUp={() => {
					if (dragging.current) recordScrub('loupe')
					dragging.current = false
				}}
			>
				<canvas ref={canvasRef} className="block h-full w-full" aria-hidden="true" />

				<div
					ref={loupeRef}
					aria-hidden="true"
					className="pointer-events-none absolute top-2 bottom-2 flex flex-col justify-between rounded-[1px] border-[1.5px] border-fg bg-bg/15 px-2 py-1.5 font-mono shadow-[0_10px_28px_rgb(9_9_11/0.14)] backdrop-blur-[0.5px] will-change-[left,transform]"
					style={{
						left: `${Math.max(10, Math.min(90, focusFraction * 100))}%`,
						transform: 'translateX(-50%)',
					}}
				>
					<div className="flex items-center justify-between gap-2 bg-bg/85 px-1 text-[10.5px] font-semibold text-fg tabular-nums">
						<span>{formatClock(focusSeconds)}</span>
						{focusChapter?.kind && (
							<span className="text-[9.5px] font-medium text-muted uppercase">
								{focusChapter.kind}
							</span>
						)}
					</div>
					{focusChapter && (
						<div className="truncate bg-bg/85 px-1 text-[9.5px] font-medium text-add">
							{focusChapter.heading}
						</div>
					)}
				</div>

				<div className="sr-only">
					<Slider
						value={position}
						onValueChange={change}
						onValueCommit={commit}
						min={0}
						max={total}
						step={1}
						largeStep={30}
						format={(seconds) => `${spoken(seconds)} of ${spoken(total)}`}
					>
						<SliderControl>
							<SliderTrack>
								<SliderIndicator />
								<SliderThumb aria-label="Position" />
							</SliderTrack>
						</SliderControl>
					</Slider>
				</div>
			</div>

			<div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line py-3">
				<div className="flex items-center gap-1.5">
					<Button
						type="button"
						data-variant="solid"
						aria-label={playing ? 'Pause' : 'Play'}
						onClick={toggle}
						className={`h-8.5! w-8.5! shrink-0 p-0! ${
							playing ? 'border-add! bg-add! text-[#051a0f]!' : 'border-fg! bg-fg! text-bg!'
						}`}
					>
						{playing ? (
							<svg
								width="11"
								height="11"
								viewBox="0 0 12 12"
								fill="currentColor"
								aria-hidden="true"
							>
								<rect x="2" y="1.5" width="3" height="9" rx="0.5" />
								<rect x="7" y="1.5" width="3" height="9" rx="0.5" />
							</svg>
						) : (
							<svg
								width="11"
								height="11"
								viewBox="0 0 12 12"
								fill="currentColor"
								aria-hidden="true"
							>
								<polygon points="2.5,1.5 10.5,6 2.5,10.5" />
							</svg>
						)}
					</Button>
					<Button
						type="button"
						data-variant="quiet"
						onClick={() => skip(-15)}
						aria-label="Back 15 seconds"
						className="h-8! px-2! font-mono text-xs tabular-nums"
					>
						-15
					</Button>
					<Button
						type="button"
						data-variant="quiet"
						onClick={() => skip(15)}
						aria-label="Forward 15 seconds"
						className="h-8! px-2! font-mono text-xs tabular-nums"
					>
						+15
					</Button>
					<span className="px-1.5 font-mono text-xs text-fg tabular-nums">
						<span role="status">{MESSAGE[status]}</span>
						{status === 'ready' && (
							<span>
								{formatClock(position)}
								<span className="text-muted max-[380px]:hidden"> / {formatClock(total)}</span>
							</span>
						)}
					</span>
					<Button
						type="button"
						data-variant="quiet"
						onClick={cycleSpeed}
						aria-label={`Playback speed ${speed}x`}
						className="h-8! px-2! font-mono text-xs tabular-nums"
					>
						{speed.toFixed(speed % 1 === 0 ? 1 : 2)}×
					</Button>
				</div>

				{actions && <div className="flex items-center gap-1">{actions}</div>}
			</div>
		</div>
	)
}
