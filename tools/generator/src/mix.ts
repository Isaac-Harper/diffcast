import { stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Segment, Turn } from '../../../shared/contract.ts'
import { ffmpeg, probeDurationSeconds } from './child-process.ts'
import { log } from './log.ts'

const GAP_BETWEEN_SEGMENTS_SECONDS = 0.85
const GAP_BETWEEN_SPEAKERS_SECONDS = 0.3
const GAP_SAME_SPEAKER_SECONDS = 0.15

export type MixedEpisode = { file: string; durationSeconds: number; bytes: number }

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

export function buildChapterMetadata(
	turns: Turn[],
	durationsSeconds: number[],
	segments: readonly Segment[],
	date: string
): string | null {
	if (segments.length === 0 || turns.length !== durationsSeconds.length) return null
	const ranges = new Map<number, { startMs: number; endMs: number }>()
	let cursorMs = 0
	for (let index = 0; index < turns.length; index += 1) {
		const turn = turns[index]
		const durationMs = Math.round((durationsSeconds[index] ?? 0) * 1000)
		const gapMs = Math.round(gapAfter(turns, index) * 1000)
		const endMs = cursorMs + durationMs
		if (turn?.segment !== undefined && turn.segment < segments.length) {
			const existing = ranges.get(turn.segment)
			if (existing) existing.endMs = endMs
			else ranges.set(turn.segment, { startMs: cursorMs, endMs })
		}
		cursorMs = endMs + gapMs
	}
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
	if (hasSegments) {
		const durations = await Promise.all(clips.map((clip) => probeDurationSeconds(clip)))
		const metadata = buildChapterMetadata(turns, durations, segments, date)
		if (metadata) {
			const metaFile = join(directory, 'chapters.ffmeta')
			await writeFile(metaFile, metadata)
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
	const mixed = await probeMix(file)
	log(`mix: ${mixed.durationSeconds}s, ${mixed.bytes} bytes`)
	return mixed
}

export async function probeMix(file: string): Promise<MixedEpisode> {
	const durationSeconds = await probeDurationSeconds(file)
	const { size } = await stat(file)
	return { file, durationSeconds, bytes: size }
}
