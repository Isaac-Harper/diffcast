import type { Segment } from '@shared/contract'
import { sql } from '../db'
import { sharedNotes } from '../episode-share'
import type { SharedEpisode } from '../episode-share'

export interface ListenerEpisodeShare {
	episode_id: number
	published_on: string
	title: string
	share_id: string | null
}

export type ShareOutcome =
	| { status: 'shared'; shareId: string }
	| { status: 'unknown_episode' }
	| { status: 'not_shareable' }

function shareableListener() {
	return sql`(l.comped AND l.stripe_customer_id IS NULL AND l.stripe_subscription_id IS NULL
		AND l.subscription_status IS NULL)`
}

export async function createEpisodeShare(episodeId: number, newId: string): Promise<ShareOutcome> {
	const rows = (await sql`
		WITH target AS (
			SELECT e.id, ${shareableListener()} AS shareable
			FROM episodes e JOIN listeners l ON l.id = e.listener_id
			WHERE e.id = ${episodeId}
		), existing AS (
			SELECT s.id FROM episode_shares s JOIN target ON target.id = s.episode_id
			WHERE target.shareable AND s.revoked_at IS NULL
		), inserted AS (
			INSERT INTO episode_shares (id, episode_id)
			SELECT ${newId}, target.id FROM target
			WHERE target.shareable AND NOT EXISTS (SELECT 1 FROM existing)
			ON CONFLICT (episode_id) WHERE revoked_at IS NULL DO NOTHING
			RETURNING id
		)
		SELECT target.shareable,
			(SELECT id FROM existing UNION ALL SELECT id FROM inserted LIMIT 1) AS share_id
		FROM target
	`) as { shareable: boolean; share_id: string | null }[]
	const row = rows[0]
	if (!row) return { status: 'unknown_episode' }
	if (!row.shareable) return { status: 'not_shareable' }
	if (row.share_id === null) throw new Error(`Episode ${episodeId} share was not created`)
	return { status: 'shared', shareId: row.share_id }
}

export async function revokeEpisodeShare(shareId: string): Promise<void> {
	await sql`UPDATE episode_shares SET revoked_at = now() WHERE id = ${shareId} AND revoked_at IS NULL`
}

export async function findSharedEpisode(shareId: string): Promise<SharedEpisode | null> {
	const rows = (await sql`
		SELECT e.title, e.published_on::text, e.summary, e.duration_seconds, e.segments
		FROM episode_shares s JOIN episodes e ON e.id = s.episode_id
		WHERE s.id = ${shareId} AND s.revoked_at IS NULL
	`) as {
		title: string
		published_on: string
		summary: string
		duration_seconds: number
		segments: Segment[]
	}[]
	const row = rows[0]
	if (!row) return null
	return {
		title: row.title,
		publishedOn: row.published_on,
		summary: row.summary,
		durationSeconds: row.duration_seconds,
		notes: sharedNotes(row.segments),
	}
}

export async function sharedEpisodeAudio(shareId: string): Promise<string | null> {
	const rows = (await sql`
		SELECT e.audio_url FROM episode_shares s JOIN episodes e ON e.id = s.episode_id
		WHERE s.id = ${shareId} AND s.revoked_at IS NULL
	`) as { audio_url: string }[]
	return rows[0]?.audio_url ?? null
}

export async function listListenerEpisodeShares(
	listenerId: number,
	limit: number
): Promise<ListenerEpisodeShare[]> {
	return (await sql`
		SELECT e.id AS episode_id, e.published_on::text, e.title, s.id AS share_id
		FROM episodes e
		LEFT JOIN episode_shares s ON s.episode_id = e.id AND s.revoked_at IS NULL
		WHERE e.listener_id = ${listenerId}
		ORDER BY e.published_on DESC LIMIT ${limit}
	`) as ListenerEpisodeShare[]
}
