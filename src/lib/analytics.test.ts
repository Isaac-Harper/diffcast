// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
	calls: [] as [string, Record<string, unknown> | undefined][],
}))

vi.mock('@vercel/analytics', () => ({
	track: (name: string, properties?: Record<string, unknown>) => {
		state.calls.push([name, properties])
	},
}))

import { trackEvent } from './analytics-client'

beforeEach(() => {
	state.calls = []
})

describe('trackEvent', () => {
	it('forwards event name and properties to Vercel Analytics', () => {
		trackEvent('episode_played', { surface: 'sample' })
		trackEvent('episode_milestone', { surface: 'account', milestone: 50 })
		trackEvent('welcome_links_revealed')

		expect(state.calls).toEqual([
			['episode_played', { surface: 'sample' }],
			['episode_milestone', { surface: 'account', milestone: 50 }],
			['welcome_links_revealed', undefined],
		])
	})
})
