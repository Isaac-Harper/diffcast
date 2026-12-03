import { describe, expect, it } from 'vitest'
import { creditThresholdUsd } from './credit-alert'

describe('creditThresholdUsd', () => {
	it('floors at five dollars for a small audience', () => {
		expect(creditThresholdUsd(0)).toBe(5)
		expect(creditThresholdUsd(1)).toBe(5)
		expect(creditThresholdUsd(2)).toBe(5)
	})

	it('is three days of spend at 60 cents per listener once that passes five dollars', () => {
		expect(creditThresholdUsd(3)).toBe(5.4)
		expect(creditThresholdUsd(10)).toBe(18)
		expect(creditThresholdUsd(100)).toBe(180)
	})
})
