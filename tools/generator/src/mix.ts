import { readFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Segment, Turn } from '../../../shared/contract.ts'
import { computeWaveformPeaks, WAVEFORM_BUCKETS } from '../../../shared/waveform.ts'
import { ffmpeg, ffmpegStdoutBuffer, probeDurationSeconds } from './child-process.ts'
import { log } from './log.ts'

const GAP_BETWEEN_SEGMENTS_SECONDS = 0.85
const GAP_BETWEEN_SPEAKERS_SECONDS = 0.3
const GAP_SAME_SPEAKER_SECONDS = 0.15

export type MixedEpisode = {
	file: string
	durationSeconds: number
	bytes: number
	segmentStarts: Record<number, number>
	waveform: number[]
}

export function gapAfter(turns: Turn[], index: number): number {
	const current = turns[index]
	const following = turns[index + 1]
	if (!current || !following) return 0
	if (
		current.segment !== undefined &&
		following.segment !== undefined &&
		current.segment !== following.segment
	) {
		return GAP_BETWEEN_SEGMENTS_SECONDS
	}
	return current.speaker === following.speaker
		? GAP_SAME_SPEAKER_SECONDS
		: GAP_BETWEEN_SPEAKERS_SECONDS
}

function escapeFfmetadata(value: string): string {
	return value.replace(/[=;#\\\n]/g, (char) => (char === '\n' ? ' ' : `\\${char}`))
}

export function segmentRanges(
	turns: Turn[],
	durationsSeconds: number[],
	segmentCount: number
): Map<number, { startMs: number; endMs: number }> {
	const ranges = new Map<number, { startMs: number; endMs: number }>()
	if (segmentCount === 0 || turns.length !== durationsSeconds.length) return ranges
	let cursorMs = 0
	for (let index = 0; index < turns.length; index += 1) {
		const turn = turns[index]
		const durationMs = Math.round((durationsSeconds[index] ?? 0) * 1000)
		const gapMs = Math.round(gapAfter(turns, index) * 1000)
		const endMs = cursorMs + durationMs
		if (turn?.segment !== undefined && turn.segment < segmentCount) {
			const existing = ranges.get(turn.segment)
			if (existing) existing.endMs = endMs
			else ranges.set(turn.segment, { startMs: cursorMs, endMs })
		}
		cursorMs = endMs + gapMs
	}
	return ranges
}

export function segmentStartsFromRanges(
	ranges: Map<number, { startMs: number; endMs: number }>
): Record<number, number> {
	const starts: Record<number, number> = {}
	for (const [segmentIndex, range] of [...ranges.entries()].sort((a, b) => a[0] - b[0])) {
		if (range.endMs > range.startMs) starts[segmentIndex] = Math.round(range.startMs / 1000)
	}
	return starts
}

export function applySegmentStarts(
	segments: readonly Segment[],
	starts: Record<number, number>
): Segment[] {
	return segments.map((segment, index) => {
		const start = starts[index]
		return start !== undefined ? { ...segment, startSeconds: start } : segment
	})
}

export function buildChapterMetadata(
	turns: Turn[],
	durationsSeconds: number[],
	segments: readonly Segment[],
	date: string
): string | null {
	const ranges = segmentRanges(turns, durationsSeconds, segments.length)
	if (ranges.size === 0) return null
	const lines = [
		';FFMETADATA1',
		`title=${escapeFfmetadata(`Diffcast ${date}`)}`,
		'artist=Diffcast',
		`date=${date}`,
	]
	for (const [segmentIndex, range] of [...ranges.entries()].sort((a, b) => a[0] - b[0])) {
		const heading = segments[segmentIndex]?.heading
		if (!heading || range.endMs <= range.startMs) continue
		lines.push(
			'[CHAPTER]',
			'TIMEBASE=1/1000',
			`START=${range.startMs}`,
			`END=${range.endMs}`,
			`title=${escapeFfmetadata(heading)}`
		)
	}
	return `${lines.join('\n')}\n`
}

export async function mixEpisode(
	directory: string,
	turns: Turn[],
	clips: string[],
	date: string,
	segments: readonly Segment[] = []
): Promise<MixedEpisode> {
	if (clips.length !== turns.length) throw new Error('clip count does not match turn count')
	const inputs: string[] = []
	const filters: string[] = []
	const labels: string[] = []
	clips.forEach((clip, index) => {
		inputs.push('-i', clip)
		const pad = gapAfter(turns, index)
		filters.push(
			`[${index}:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=mono${pad ? `,apad=pad_dur=${pad}` : ''}[a${index}]`
		)
		labels.push(`[a${index}]`)
	})
	filters.push(
		`${labels.join('')}concat=n=${clips.length}:v=0:a=1,loudnorm=I=-16:TP=-1.5:LRA=11[out]`
	)
	const hasSegments = segments.length > 0 && turns.some((turn) => turn.segment !== undefined)
	let metadataArgs: string[] = [
		'-metadata',
		`title=Diffcast ${date}`,
		'-metadata',
		'artist=Diffcast',
		'-metadata',
		`date=${date}`,
	]
	let segmentStarts: Record<number, number> = {}
	if (hasSegments) {
		const durations = await Promise.all(clips.map((clip) => probeDurationSeconds(clip)))
		const ranges = segmentRanges(turns, durations, segments.length)
		segmentStarts = segmentStartsFromRanges(ranges)
		const metadata = buildChapterMetadata(turns, durations, segments, date)
		if (metadata) {
			const metaFile = join(directory, 'chapters.ffmeta')
			await writeFile(metaFile, metadata)
			await writeFile(join(directory, 'chapters.json'), JSON.stringify({ starts: segmentStarts }))
			inputs.push('-f', 'ffmetadata', '-i', metaFile)
			metadataArgs = ['-map_metadata', String(clips.length), '-id3v2_version', '3']
		}
	}
	const file = join(directory, 'episode.mp3')
	await ffmpeg([
		...inputs,
		'-filter_complex',
		filters.join(';'),
		'-map',
		'[out]',
		'-ar',
		'44100',
		'-ac',
		'1',
		'-c:a',
		'libmp3lame',
		'-b:a',
		'96k',
		...metadataArgs,
		file,
	])
	const mixed = await probeMix(file, segmentStarts)
	log(`mix: ${mixed.durationSeconds}s, ${mixed.bytes} bytes`)
	return mixed
}

async function readSavedStarts(audioFile: string): Promise<Record<number, number>> {
	const chaptersPath = audioFile.replace(/episode\.mp3$/, 'chapters.json')
	if (chaptersPath === audioFile) return {}
	try {
		const parsed = JSON.parse(await readFile(chaptersPath, 'utf8')) as {
			starts?: Record<string, number>
		}
		const starts: Record<number, number> = {}
		for (const [key, value] of Object.entries(parsed.starts ?? {})) {
			if (/^\d+$/.test(key) && typeof value === 'number' && Number.isFinite(value) && value >= 0) {
				starts[Number(key)] = Math.round(value)
			}
		}
		return starts
	} catch {
		return {}
	}
}

export async function extractWaveformPeaks(
	file: string,
	buckets = WAVEFORM_BUCKETS
): Promise<number[]> {
	const pcm = await ffmpegStdoutBuffer([
		'-i',
		file,
		'-ac',
		'1',
		'-ar',
		'4000',
		'-f',
		's16le',
		'pipe:1',
	])
	const sampleCount = Math.floor(pcm.byteLength / 2)
	const samples = new Int16Array(pcm.buffer, pcm.byteOffset, sampleCount)
	return computeWaveformPeaks(samples, buckets)
}

export async function probeMix(
	file: string,
	starts?: Record<number, number>
): Promise<MixedEpisode> {
	const [durationSeconds, fileStat, waveform] = await Promise.all([
		probeDurationSeconds(file),
		stat(file),
		extractWaveformPeaks(file),
	])
	return {
		file,
		durationSeconds,
		bytes: fileStat.size,
		segmentStarts: starts ?? (await readSavedStarts(file)),
		waveform,
	}
}
