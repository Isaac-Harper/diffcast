import { describe, expect, it } from 'vitest'
import { activeChapterIndex, computeWaveformPeaks } from '@shared/waveform'

describe('computeWaveformPeaks', () => {
	it('returns normalized peaks in 0..100 preserving silence and relative loudness', () => {
		const samples = new Int16Array(500)
		for (let i = 100; i < 200; i += 1) samples[i] = 6000
		for (let i = 200; i < 300; i += 1) samples[i] = 15000
		for (let i = 300; i < 400; i += 1) samples[i] = 24000
		const peaks = computeWaveformPeaks(samples, 5)
		expect(peaks).toHaveLength(5)
		expect(peaks[0]).toBe(0)
		expect(peaks[1]).toBeGreaterThan(10)
		expect(peaks[2]).toBeGreaterThan(peaks[1]!)
		expect(peaks[3]).toBe(100)
		expect(peaks[2]).toBeLessThan(peaks[3]!)
		expect(peaks[4]).toBe(0)
	})

	it('returns zeros for empty or silent input', () => {
		expect(computeWaveformPeaks(new Int16Array(0), 8)).toEqual([0, 0, 0, 0, 0, 0, 0, 0])
		expect(computeWaveformPeaks(new Float32Array(32), 4)).toEqual([0, 0, 0, 0])
	})
})

describe('activeChapterIndex', () => {
	const chapters = [
		{ heading: 'First', startSeconds: 0 },
		{ heading: 'Second', startSeconds: 120 },
		{ heading: 'Third', startSeconds: 300 },
	]

	it('picks the latest segment whose startSeconds is at or before playback time', () => {
		expect(activeChapterIndex(chapters, 0)).toBe(0)
		expect(activeChapterIndex(chapters, 119)).toBe(0)
		expect(activeChapterIndex(chapters, 120)).toBe(1)
		expect(activeChapterIndex(chapters, 450)).toBe(2)
	})

	it('returns -1 when segments have no timestamps', () => {
		expect(activeChapterIndex([{ heading: 'Untimed' }], 40)).toBe(-1)
	})
})
