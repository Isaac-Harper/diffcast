import { describe, expect, it } from 'vitest'
import { sourceHost } from './analytics-schema'
import { parseBrowserEvent, publicAnalyticsUrl } from './events'

describe('browser events', () => {
	it('accepts only the kinds a browser may record', () => {
		expect(parseBrowserEvent({ kind: 'landing_view' })).toBe('landing_view')
		expect(parseBrowserEvent({ kind: 'sample_play' })).toBe('sample_play')
		expect(parseBrowserEvent({ kind: 'paid' })).toBeNull()
		expect(parseBrowserEvent({ kind: 'nope' })).toBeNull()
		expect(parseBrowserEvent(null)).toBeNull()
		expect(parseBrowserEvent('landing_view')).toBeNull()
	})
})

describe('analytics urls', () => {
	it('keeps allowed routes without query/hash, redacts feed tokens, and drops admin/unknown routes', () => {
		expect(publicAnalyticsUrl('https://diffcast.fm/')).toBe('https://diffcast.fm/')
		expect(publicAnalyticsUrl('https://diffcast.fm/start?canceled=1')).toBe(
			'https://diffcast.fm/start'
		)
		expect(publicAnalyticsUrl('https://diffcast.fm/signin?next=%2Faccount')).toBe(
			'https://diffcast.fm/signin'
		)
		expect(publicAnalyticsUrl('https://diffcast.fm/signin/confirm?token=secret')).toBe(
			'https://diffcast.fm/signin/confirm'
		)
		expect(publicAnalyticsUrl('https://diffcast.fm/welcome?session_id=cs_1')).toBe(
			'https://diffcast.fm/welcome'
		)
		expect(publicAnalyticsUrl('https://diffcast.fm/account#episode-42')).toBe(
			'https://diffcast.fm/account'
		)
		expect(publicAnalyticsUrl('https://diffcast.fm/oauth/authorize?client_id=x&state=y')).toBe(
			'https://diffcast.fm/oauth/authorize'
		)
		expect(publicAnalyticsUrl(`https://diffcast.fm/l/${'a'.repeat(64)}?foo=bar`)).toBe(
			'https://diffcast.fm/l/[token]'
		)
		expect(publicAnalyticsUrl('https://diffcast.fm/admin')).toBeNull()
		expect(publicAnalyticsUrl('https://diffcast.fm/admin/listeners/5')).toBeNull()
		expect(publicAnalyticsUrl('https://diffcast.fm/login')).toBeNull()
		expect(publicAnalyticsUrl('https://diffcast.fm/l/a/extra')).toBeNull()
		expect(publicAnalyticsUrl('not-a-url')).toBeNull()
	})
})

describe('sourceHost', () => {
	it('extracts clean hostnames without www or paths', () => {
		expect(sourceHost('https://www.reuters.com/tech/story?ref=1')).toBe('reuters.com')
		expect(sourceHost('https://blog.cloudflare.com/post')).toBe('blog.cloudflare.com')
		expect(sourceHost('not a url')).toBeNull()
	})
})
