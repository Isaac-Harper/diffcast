import { randomBytes } from 'node:crypto'
import type { Segment } from '@shared/contract'
import { parseSignupRef } from './signup'

const SHARE_ID = /^[A-Za-z0-9_-]{22}$/
const DEFAULT_SHARE_REF = 'share'

export interface SharedNote {
	kind: string
	heading: string
	startSeconds: number | null
	sources: { title: string; url: string }[]
}

export interface SharedEpisode {
	title: string
	publishedOn: string
	summary: string
	durationSeconds: number
	notes: SharedNote[]
}

export interface ShareBilling {
	comped: boolean
	stripe_customer_id: string | null
	stripe_subscription_id: string | null
	subscription_status: string | null
}

export function canShareEpisodesOf(listener: ShareBilling): boolean {
	return (
		listener.comped &&
		listener.stripe_customer_id === null &&
		listener.stripe_subscription_id === null &&
		listener.subscription_status === null
	)
}

export function newShareId(): string {
	return randomBytes(16).toString('base64url')
}

export function isShareId(value: string): boolean {
	return SHARE_ID.test(value)
}

export function shareUrl(origin: string, shareId: string): string {
	return `${origin}/e/${shareId}`
}

export function shareAudioPath(shareId: string): string {
	return `/api/share/${shareId}/audio`
}

export function shareStartPath(ref: unknown): string {
	return `/start?ref=${parseSignupRef(ref) ?? DEFAULT_SHARE_REF}`
}

export function sharedNotes(segments: readonly Segment[]): SharedNote[] {
	return segments.map((segment) => ({
		kind: segment.kind,
		heading: segment.heading,
		startSeconds: segment.startSeconds ?? null,
		sources: segment.sources.map((source) => ({ title: source.title, url: source.url })),
	}))
}
