export const WAVEFORM_BUCKETS = 120

const SILENCE_FLOOR = 0.012

export function computeWaveformPeaks(
	samples: Int16Array | Float32Array,
	buckets = WAVEFORM_BUCKETS
): number[] {
	if (buckets <= 0) return []
	if (samples.length === 0) return Array.from({ length: buckets }, () => 0)

	const raw = new Float64Array(buckets)
	const samplesPerBucket = samples.length / buckets
	const isInt16 = samples instanceof Int16Array
	const divisor = isInt16 ? 32768 : 1

	let peakMax = 0
	let nonSilentMin = Number.POSITIVE_INFINITY
	for (let bucket = 0; bucket < buckets; bucket += 1) {
		const start = Math.floor(bucket * samplesPerBucket)
		const end = Math.max(
			start + 1,
			Math.min(samples.length, Math.floor((bucket + 1) * samplesPerBucket))
		)
		let sumSquares = 0
		let count = 0
		for (let i = start; i < end; i += 1) {
			const sample = (samples[i] ?? 0) / divisor
			sumSquares += sample * sample
			count += 1
		}
		const rms = count > 0 ? Math.sqrt(sumSquares / count) : 0
		raw[bucket] = rms
		if (rms > peakMax) peakMax = rms
		if (rms >= SILENCE_FLOOR && rms < nonSilentMin) nonSilentMin = rms
	}

	if (peakMax < SILENCE_FLOOR) return Array.from({ length: buckets }, () => 0)

	const floor = Number.isFinite(nonSilentMin) ? nonSilentMin * 0.92 : 0
	const span = Math.max(1e-6, peakMax - floor)

	const peaks: number[] = []
	for (let bucket = 0; bucket < buckets; bucket += 1) {
		const rms = raw[bucket] ?? 0
		if (rms < SILENCE_FLOOR) {
			peaks.push(0)
			continue
		}
		const stretched = Math.max(0, Math.min(1, (rms - floor) / span))
		const shaped = 0.14 + 0.86 * Math.pow(stretched, 0.85)
		peaks.push(Math.round(shaped * 100))
	}
	return peaks
}

export interface TimedChapter {
	heading: string
	startSeconds?: number | null
	kind?: string
}

export function activeChapterIndex(chapters: readonly TimedChapter[], seconds: number): number {
	let matched = -1
	for (let index = 0; index < chapters.length; index += 1) {
		const start = chapters[index]?.startSeconds
		if (typeof start === 'number' && start <= seconds) {
			matched = index
		}
	}
	return matched
}
