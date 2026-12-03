import { describe, expect, it } from 'vitest'
import { emptyDailyRetryMessage, shouldRetryEmptyDaily } from './empty-daily.ts'

const PACIFIC = 'America/Los_Angeles'

function decide(overrides: Partial<Parameters<typeof shouldRetryEmptyDaily>[0]>): boolean {
	return shouldRetryEmptyDaily({
		format: 'daily',
		storyCount: 0,
		timezone: PACIFIC,
		now: new Date('2026-12-03T12:05:00Z'),
		...overrides,
	})
}

describe('shouldRetryEmptyDaily', () => {
	it('retries an empty daily from 03:00 up to 04:59 local', () => {
		expect(decide({ now: new Date('2026-12-03T11:00:00Z') })).toBe(true)
		expect(decide({ now: new Date('2026-12-03T11:05:00Z') })).toBe(true)
		expect(decide({ now: new Date('2026-12-03T12:05:00Z') })).toBe(true)
		expect(decide({ now: new Date('2026-12-03T12:59:00Z') })).toBe(true)
	})

	it('publishes the quiet day from 05:00 local', () => {
		expect(decide({ now: new Date('2026-12-03T13:00:00Z') })).toBe(false)
		expect(decide({ now: new Date('2026-12-03T13:05:00Z') })).toBe(false)
		expect(decide({ now: new Date('2026-12-03T13:55:00Z') })).toBe(false)
	})

	it('publishes outside the window', () => {
		expect(decide({ now: new Date('2026-12-03T10:59:00Z') })).toBe(false)
		expect(decide({ now: new Date('2026-12-03T20:00:00Z') })).toBe(false)
	})

	it('never retries weekly recaps or week aheads', () => {
		expect(decide({ format: 'weekly_recap' })).toBe(false)
		expect(decide({ format: 'week_ahead' })).toBe(false)
	})

	it('never retries when there are stories', () => {
		expect(decide({ storyCount: 1 })).toBe(false)
	})

	it('reads the clock in the listener time zone, across daylight saving', () => {
		const tokyo = { timezone: 'Asia/Tokyo' }
		expect(decide({ ...tokyo, now: new Date('2026-12-02T19:05:00Z') })).toBe(true)
		expect(decide({ ...tokyo, now: new Date('2026-12-02T20:05:00Z') })).toBe(false)
		expect(decide({ ...tokyo, now: new Date('2026-12-03T12:05:00Z') })).toBe(false)
		expect(decide({ now: new Date('2026-07-03T10:05:00Z') })).toBe(true)
		expect(decide({ now: new Date('2026-07-03T12:05:00Z') })).toBe(false)
	})
})

describe('emptyDailyRetryMessage', () => {
	it('names the local time', () => {
		expect(emptyDailyRetryMessage(new Date('2026-12-03T12:05:00Z'), PACIFIC)).toBe(
			'0 stories at 04:05, retrying at the next hourly run'
		)
	})
})
