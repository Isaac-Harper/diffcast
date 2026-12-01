import { describe, expect, it } from 'vitest'
import { selectDue } from './due'
import { FIRST_EPISODE_GRACE_MS, overdueCandidates } from './overdue'

const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7]
const LA = 'America/Los_Angeles'

describe('first episode', () => {
	const listeners = [
		{ id: 1, timezone: LA, days: [6, 7] },
		{ id: 2, timezone: LA, days: [6, 7] },
	]

	it('is due in any hour and on any day until a first episode exists', () => {
		const tuesdayAfternoon = new Date('2026-11-17T14:20:00-08:00')
		expect(
			selectDue(
				listeners,
				tuesdayAfternoon,
				() => false,
				(id) => id === 1
			)
		).toEqual([{ listener: listeners[0], date: '2026-11-17', format: 'daily' }])
	})

	it('is daily even when the normal rule would pick a weekend format', () => {
		const saturdayMorning = new Date('2026-11-21T04:00:00-08:00')
		expect(
			selectDue(
				listeners,
				saturdayMorning,
				() => false,
				(id) => id === 1
			)
		).toEqual([
			{ listener: listeners[0], date: '2026-11-21', format: 'daily' },
			{ listener: listeners[1], date: '2026-11-21', format: 'weekly_recap' },
		])
	})

	it('is not due again once made today', () => {
		const evening = new Date('2026-11-17T20:00:00-08:00')
		expect(
			selectDue(
				listeners,
				evening,
				(id, date) => id === 1 && date === '2026-11-17',
				() => true
			)
		).toEqual([{ listener: listeners[1], date: '2026-11-17', format: 'daily' }])
	})

	it('runs immediately when an admin queues force_run_on, even outside the morning window or on rerun', () => {
		const queued = { id: 1, timezone: LA, days: [1, 2, 3, 4, 5], force_run_on: '2026-11-21' }
		const afternoon = new Date('2026-11-21T15:30:00-08:00')
		expect(
			selectDue(
				[queued],
				afternoon,
				() => true,
				() => false
			)
		).toEqual([{ listener: queued, date: '2026-11-21', format: 'weekly_recap', forced: true }])
	})
})

describe('overdue candidates', () => {
	const ana = { id: 1, timezone: LA, days: EVERY_DAY }
	const weekdays = { id: 2, timezone: LA, days: [1, 2, 3, 4, 5] }
	const kolkata = { id: 3, timezone: 'Asia/Kolkata', days: EVERY_DAY }

	it('flags picked days from 05:30 to 06:59 local', () => {
		const none = () => null
		expect(overdueCandidates([ana], new Date('2026-11-17T05:29:00-08:00'), none)).toEqual([])
		expect(overdueCandidates([ana], new Date('2026-11-17T05:35:00-08:00'), none)).toEqual([
			{ listenerId: 1, date: '2026-11-17', timezone: LA },
		])
		expect(overdueCandidates([ana], new Date('2026-11-17T06:59:00-08:00'), none)).toHaveLength(1)
		expect(overdueCandidates([ana], new Date('2026-11-17T07:00:00-08:00'), none)).toEqual([])
		expect(overdueCandidates([weekdays], new Date('2026-11-21T05:35:00-08:00'), none)).toEqual([])
	})

	it('catches half hour zones in an hourly run at :35 UTC', () => {
		const runs = Array.from({ length: 24 }, (_, hour) => new Date(Date.UTC(2026, 10, 17, hour, 35)))
		const hits = runs.filter((run) => overdueCandidates([kolkata], run, () => null).length > 0)
		expect(hits.map((run) => run.toISOString())).toEqual(['2026-11-17T00:35:00.000Z'])
	})

	it('waits out the grace period for a first episode, on any day and hour', () => {
		const signedUp = new Date('2026-11-21T14:00:00-08:00')
		const since = (id: number) => (id === 2 ? signedUp : null)
		const early = new Date(signedUp.getTime() + FIRST_EPISODE_GRACE_MS - 60_000)
		expect(overdueCandidates([weekdays], early, since)).toEqual([])
		const late = new Date(signedUp.getTime() + FIRST_EPISODE_GRACE_MS)
		expect(overdueCandidates([weekdays], late, since)).toEqual([
			{ listenerId: 2, date: '2026-11-21', timezone: LA },
		])
		const newAtDawn = new Date('2026-11-17T05:35:00-08:00')
		expect(overdueCandidates([ana], newAtDawn, () => newAtDawn)).toEqual([])
	})
})
