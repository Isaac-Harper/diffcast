import { createHash } from 'node:crypto'
import { audioVersion, episodeAudioUrl } from './feed-tokens'
import type { FeedEpisode } from './episode-types'
import { CONTACT_EMAIL, SITE_NAME } from './site'
import { zonedInstant } from './time'

export const FEED_EPISODES = 30
export const PUBLISH_HOUR = 6

const CHANNEL_DESCRIPTION =
	'What changed since yesterday. An eight minute news podcast made every morning from whatever you follow. Every segment links its sources.'

export interface WelcomeTrailer {
	title: string
	summary: string
	audioPath: string
	audioBytes: number
	durationSeconds: number
	publishedOn: string
}

export const DEFAULT_WELCOME_TRAILER: WelcomeTrailer = {
	title: 'Welcome to Diffcast (sample episode)',
	summary:
		'Your private Diffcast feed is connected. Your first personalized episode arrives by 6:00 AM on your next scheduled day. Until then, listen to a sample episode to verify playback.',
	audioPath: '/sample/diffcast-sample.mp3',
	audioBytes: 6_706_704,
	durationSeconds: 559,
	publishedOn: '2026-12-01',
}

export function xmlEscape(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&apos;')
		.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
}

function cdata(value: string): string {
	return `<![CDATA[${value.replace(/]]>/g, ']]]]><![CDATA[>')}]]>`
}

export function pubDate(date: string, timeZone: string, createdAt?: string): string {
	const scheduled = zonedInstant(date, PUBLISH_HOUR, timeZone)
	if (createdAt) {
		const created = new Date(createdAt)
		if (!Number.isNaN(created.getTime()) && created.getTime() < scheduled.getTime()) {
			return created.toUTCString()
		}
	}
	return scheduled.toUTCString()
}

export function episodeDescription(episode: FeedEpisode, feedbackUrl?: string): string {
	const parts = [episode.summary]
	for (const segment of episode.segments) {
		parts.push(
			[segment.heading, ...segment.sources.map((source) => `${source.title}: ${source.url}`)].join(
				'\n'
			)
		)
	}
	if (feedbackUrl) {
		parts.push(`Rate this episode or adjust your topics: ${feedbackUrl}`)
	}
	return parts.join('\n\n')
}

export function episodeNotes(episode: FeedEpisode, feedbackUrl?: string): string {
	const parts = [`<p>${xmlEscape(episode.summary)}</p>`]
	for (const segment of episode.segments) {
		parts.push(`<p><strong>${xmlEscape(segment.heading)}</strong></p>`)
		if (segment.sources.length === 0) continue
		const links = segment.sources.map(
			(source) => `<li><a href="${xmlEscape(source.url)}">${xmlEscape(source.title)}</a></li>`
		)
		parts.push(`<ul>${links.join('')}</ul>`)
	}
	if (feedbackUrl) {
		parts.push(
			`<p><a href="${xmlEscape(feedbackUrl)}">Rate this episode or adjust your topics</a></p>`
		)
	}
	return parts.join('')
}

export function durationTag(seconds: number): string {
	const whole = Math.round(seconds)
	const hours = Math.floor(whole / 3600)
	const minutes = String(Math.floor((whole % 3600) / 60)).padStart(2, '0')
	const rest = String(whole % 60).padStart(2, '0')
	return `${hours}:${minutes}:${rest}`
}

export function feedEtag(timeZone: string, episodes: readonly FeedEpisode[]): string {
	const fingerprint =
		episodes.length === 0
			? `welcome:${timeZone}`
			: `${timeZone}:${episodes
					.slice(0, FEED_EPISODES)
					.map((episode) => `${episode.id}:${episode.updated_at ?? episode.audio_url}`)
					.join(',')}`
	return `W/"${createHash('sha256').update(fingerprint).digest('hex').slice(0, 16)}"`
}

function welcomeItem(origin: string, timeZone: string, trailer: WelcomeTrailer): string {
	const enclosure = `${origin}${trailer.audioPath}`
	const html = `<p>${xmlEscape(trailer.summary)}</p>`
	return `
		<item>
			<title>${xmlEscape(trailer.title)}</title>
			<guid isPermaLink="false">diffcast-welcome-${trailer.publishedOn}</guid>
			<pubDate>${pubDate(trailer.publishedOn, timeZone)}</pubDate>
			<description>${xmlEscape(trailer.summary)}</description>
			<content:encoded>${cdata(html)}</content:encoded>
			<enclosure url="${xmlEscape(enclosure)}" length="${trailer.audioBytes}" type="audio/mpeg"/>
			<itunes:duration>${durationTag(trailer.durationSeconds)}</itunes:duration>
			<itunes:explicit>false</itunes:explicit>
		</item>`
}

function feedItem(origin: string, token: string, timeZone: string, episode: FeedEpisode): string {
	const version = audioVersion(episode.audio_url)
	const enclosure = `${episodeAudioUrl(origin, token, episode.id)}?v=${version}`
	const feedbackUrl = `${origin}/account#episode-${episode.id}`
	return `
		<item>
			<title>${xmlEscape(episode.title)}</title>
			<guid isPermaLink="false">diffcast-${episode.id}-${version}</guid>
			<pubDate>${pubDate(episode.published_on, timeZone, episode.created_at)}</pubDate>
			<description>${xmlEscape(episodeDescription(episode, feedbackUrl))}</description>
			<content:encoded>${cdata(episodeNotes(episode, feedbackUrl))}</content:encoded>
			<enclosure url="${xmlEscape(enclosure)}" length="${episode.audio_bytes}" type="audio/mpeg"/>
			<itunes:duration>${durationTag(episode.duration_seconds)}</itunes:duration>
			<itunes:explicit>false</itunes:explicit>
		</item>`
}

export function buildFeed(
	origin: string,
	token: string,
	listener: { timezone: string },
	episodes: FeedEpisode[],
	trailer: WelcomeTrailer = DEFAULT_WELCOME_TRAILER
): string {
	const title = SITE_NAME
	const image = xmlEscape(`${origin}/cover.png`)
	const link = xmlEscape(`${origin}/`)
	const items =
		episodes.length === 0
			? welcomeItem(origin, listener.timezone, trailer)
			: episodes
					.slice(0, FEED_EPISODES)
					.map((episode) => feedItem(origin, token, listener.timezone, episode))
					.join('')
	return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:podcast="https://podcastindex.org/namespace/1.0" xmlns:content="http://purl.org/rss/1.0/modules/content/">
	<channel>
		<title>${title}</title>
		<link>${link}</link>
		<description>${CHANNEL_DESCRIPTION}</description>
		<language>en-us</language>
		<itunes:author>${title}</itunes:author>
		<itunes:owner>
			<itunes:name>${title}</itunes:name>
			<itunes:email>${xmlEscape(CONTACT_EMAIL)}</itunes:email>
		</itunes:owner>
		<itunes:type>episodic</itunes:type>
		<itunes:subtitle>What changed since yesterday.</itunes:subtitle>
		<itunes:summary>${CHANNEL_DESCRIPTION}</itunes:summary>
		<itunes:category text="News"/>
		<itunes:image href="${image}"/>
		<image>
			<url>${image}</url>
			<title>${title}</title>
			<link>${link}</link>
		</image>
		<itunes:block>Yes</itunes:block>
		<itunes:explicit>false</itunes:explicit>
		<podcast:locked>yes</podcast:locked>${items}
	</channel>
</rss>
`
}
