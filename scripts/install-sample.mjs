import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const directory = process.argv[2]
if (!directory) {
	console.error('usage: node scripts/install-sample.mjs <work dir of a --sample run>')
	process.exit(1)
}

const episode = JSON.parse(readFileSync(join(directory, 'episode.json'), 'utf8'))
const brief = JSON.parse(readFileSync(join(directory, 'brief.json'), 'utf8'))
const audio = join(directory, 'episode.mp3')
if (brief.listenerId !== 999999) {
	console.error('refusing: this work dir is not from a --sample run (listener 999999)')
	process.exit(1)
}

const probe = spawnSync(
	'ffprobe',
	['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', audio],
	{ encoding: 'utf8' }
)
const durationSeconds = Math.round(Number(probe.stdout))
if (!(durationSeconds > 0)) throw new Error('could not read the mp3 duration with ffprobe')

const pcmResult = spawnSync(
	'ffmpeg',
	[
		'-hide_banner',
		'-loglevel',
		'error',
		'-i',
		audio,
		'-ac',
		'1',
		'-ar',
		'4000',
		'-f',
		's16le',
		'pipe:1',
	],
	{ maxBuffer: 64 * 1024 * 1024 }
)
if (pcmResult.status !== 0 || !pcmResult.stdout) {
	throw new Error('could not extract waveform peaks with ffmpeg')
}
const sampleCount = Math.floor(pcmResult.stdout.byteLength / 2)
const samples = new Int16Array(pcmResult.stdout.buffer, pcmResult.stdout.byteOffset, sampleCount)
const buckets = 120
const raw = new Float64Array(buckets)
const silenceFloor = 0.012
let peakMax = 0
let nonSilentMin = Number.POSITIVE_INFINITY
for (let bucket = 0; bucket < buckets; bucket += 1) {
	const start = Math.floor((bucket * sampleCount) / buckets)
	const end = Math.max(
		start + 1,
		Math.min(sampleCount, Math.floor(((bucket + 1) * sampleCount) / buckets))
	)
	let sum = 0
	for (let i = start; i < end; i += 1) {
		const s = samples[i] / 32768
		sum += s * s
	}
	const rms = Math.sqrt(sum / Math.max(1, end - start))
	raw[bucket] = rms
	if (rms > peakMax) peakMax = rms
	if (rms >= silenceFloor && rms < nonSilentMin) nonSilentMin = rms
}
const floor = Number.isFinite(nonSilentMin) ? nonSilentMin * 0.92 : 0
const span = Math.max(1e-6, peakMax - floor)
const waveform = Array.from(raw, (rms) => {
	if (peakMax < silenceFloor || rms < silenceFloor) return 0
	const stretched = Math.max(0, Math.min(1, (rms - floor) / span))
	return Math.round((0.14 + 0.86 * Math.pow(stretched, 0.85)) * 100)
})

const target = new URL('../public/sample/', import.meta.url).pathname
mkdirSync(target, { recursive: true })
copyFileSync(audio, join(target, 'diffcast-sample.mp3'))
const details = {
	title: episode.title,
	summary: episode.summary,
	publishedOn: brief.date,
	durationSeconds,
	audioBytes: statSync(audio).size,
	waveform,
	segments: episode.segments.map((segment) => ({
		kind: segment.kind,
		heading: segment.heading,
		...(segment.topics?.[0] ? { topic: segment.topics[0] } : {}),
		...(segment.challenges ? { challenges: segment.challenges } : {}),
		...(typeof segment.startSeconds === 'number' ? { startSeconds: segment.startSeconds } : {}),
		sources: segment.sources,
	})),
}
writeFileSync(join(target, 'sample.json'), `${JSON.stringify(details, null, '\t')}\n`)
console.log(`installed ${details.title} (${durationSeconds}s) into public/sample/`)
