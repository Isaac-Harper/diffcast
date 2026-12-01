import { checkFeedToken } from '@/lib/feed-access'
import { userAgent } from '@/lib/feed-tokens'
import { buildFeed, DEFAULT_WELCOME_TRAILER, FEED_EPISODES, feedEtag } from '@/lib/feed'
import { loadSample, SAMPLE_AUDIO_PATH } from '@/lib/sample'
import { listFeedEpisodes } from '@/lib/store/episodes'
import { recordFeedFetch } from '@/lib/store/feed-tokens'
import { getListener } from '@/lib/store/listeners'

function etagMatches(header: string | null, etag: string): boolean {
	if (!header) return false
	return header
		.split(',')
		.map((part) => part.trim())
		.some(
			(candidate) =>
				candidate === '*' || candidate === etag || candidate === etag.replace(/^W\//, '')
		)
}

export async function GET(
	request: Request,
	{ params }: RouteContext<'/api/feed/[token]'>
): Promise<Response> {
	const { token } = await params
	const access = await checkFeedToken(request, token)
	if (access instanceof Response) return access

	const [listener, episodes] = await Promise.all([
		getListener(access.listenerId),
		listFeedEpisodes(access.listenerId, FEED_EPISODES),
		recordFeedFetch(access.id, userAgent(request.headers.get('user-agent'))),
	])
	if (!listener) throw new Error(`Feed token ${access.id} points at a missing listener`)

	const etag = feedEtag(listener.timezone, episodes)
	if (etagMatches(request.headers.get('if-none-match'), etag)) {
		return new Response(null, {
			status: 304,
			headers: {
				etag,
				'cache-control': 'private, max-age=300',
			},
		})
	}

	const sample = episodes.length === 0 ? loadSample() : null
	const trailer = sample
		? {
				...DEFAULT_WELCOME_TRAILER,
				audioPath: SAMPLE_AUDIO_PATH,
				audioBytes: sample.audioBytes,
				durationSeconds: sample.durationSeconds,
				publishedOn: sample.publishedOn,
			}
		: DEFAULT_WELCOME_TRAILER

	return new Response(buildFeed(new URL(request.url).origin, token, listener, episodes, trailer), {
		headers: {
			'content-type': 'application/rss+xml; charset=utf-8',
			'cache-control': 'private, max-age=300',
			etag,
		},
	})
}
