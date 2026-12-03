import { describe, expect, it } from 'vitest'
import type { Segment } from '@shared/contract'
import {
	canShareEpisodesOf,
	isShareId,
	newShareId,
	sharedNotes,
	shareStartPath,
} from './episode-share'
import { parseSignupRef } from './signup'

describe('share ids', () => {
	it('are 16 random bytes in base64url and validate only in that shape', () => {
		const ids = new Set(Array.from({ length: 50 }, () => newShareId()))
		expect(ids.size).toBe(50)
		for (const id of ids) {
			expect(id).toMatch(/^[A-Za-z0-9_-]{22}$/)
			expect(Buffer.from(id, 'base64url')).toHaveLength(16)
			expect(isShareId(id)).toBe(true)
		}
		for (const bad of ['', 'short', 'a'.repeat(21), 'a'.repeat(23), `${'a'.repeat(21)}=`, '../x']) {
			expect(isShareId(bad), bad).toBe(false)
		}
	})
})

describe('share rule', () => {
	it('allows only comped listeners with no Stripe customer, subscription or status', () => {
		const sample = {
			comped: true,
			stripe_customer_id: null,
			stripe_subscription_id: null,
			subscription_status: null,
		}
		expect(canShareEpisodesOf(sample)).toBe(true)
		for (const listener of [
			{ ...sample, comped: false },
			{ ...sample, stripe_customer_id: 'cus_a' },
			{ ...sample, stripe_subscription_id: 'sub_a' },
			{ ...sample, subscription_status: 'canceled' },
		]) {
			expect(canShareEpisodesOf(listener), JSON.stringify(listener)).toBe(false)
		}
	})
})

describe('shared notes', () => {
	it('keep kind, heading, start and sources, and drop topics, takes and packages', () => {
		const segments: Segment[] = [
			{
				heading: 'A patch release',
				kind: 'challenge',
				challenges: 'Agents are overhyped',
				topics: ['Golden State Warriors'],
				packages: ['secret-internal-package'],
				sources: [{ title: 'Release notes', url: 'https://example.com/notes' }],
				startSeconds: 42,
			},
			{
				heading: 'No start time',
				kind: 'news',
				challenges: null,
				topics: [],
				packages: [],
				sources: [],
			},
		]
		const notes = sharedNotes(segments)
		expect(notes).toEqual([
			{
				kind: 'challenge',
				heading: 'A patch release',
				startSeconds: 42,
				sources: [{ title: 'Release notes', url: 'https://example.com/notes' }],
			},
			{ kind: 'news', heading: 'No start time', startSeconds: null, sources: [] },
		])
		const text = JSON.stringify(notes)
		for (const hidden of [
			'Agents are overhyped',
			'Golden State Warriors',
			'secret-internal-package',
		]) {
			expect(text).not.toContain(hidden)
		}
	})
})

describe('signup refs', () => {
	it('accept 1 to 40 lowercase letters, digits and dashes and ignore anything else', () => {
		for (const good of ['share', 'cold-dec-2026', 'a', 'x'.repeat(40), '-']) {
			expect(parseSignupRef(good), good).toBe(good)
		}
		for (const bad of [
			'',
			'Share',
			'cold dec',
			'cold_dec',
			'x'.repeat(41),
			'ref\n',
			'émail',
			['share'],
			null,
			undefined,
			7,
		]) {
			expect(parseSignupRef(bad), String(bad)).toBeNull()
		}
	})

	it('pass a valid share page ref on to /start and fall back to share', () => {
		expect(shareStartPath('cold-dec')).toBe('/start?ref=cold-dec')
		expect(shareStartPath(undefined)).toBe('/start?ref=share')
		expect(shareStartPath('Cold Dec')).toBe('/start?ref=share')
		expect(shareStartPath(['cold-dec', 'other'])).toBe('/start?ref=share')
		expect(shareStartPath('a&next=https://evil.example')).toBe('/start?ref=share')
	})
})
