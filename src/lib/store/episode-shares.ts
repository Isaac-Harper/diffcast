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

export async function createEpisodeShare(episodeId: number, newId: string): Promise<string | null> {
	const rows = (await sql`
		WITH existing AS (
			SELECT id FROM episode_shares WHERE episode_id = ${episodeId} AND revoked_at IS NULL
		), inserted AS (
			INSERT INTO episode_shares (id, episode_id)
			SELECT ${newId}, e.id FROM episodes e
			WHERE e.id = ${episodeId} AND NOT EXISTS (SELECT 1 FROM existing)
			ON CONFLICT (episode_id) WHERE revoked_at IS NULL DO NOTHING
			RETURNING id
		)
		SELECT id FROM existing UNION ALL SELECT id FROM inserted
	`) as { id: string }[]
	return rows[0]?.id ?? null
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
