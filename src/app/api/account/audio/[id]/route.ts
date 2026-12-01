import { signedAudioUrl } from '@/lib/blob'
import { sessionListenerId } from '@/lib/listener-auth'
import { isServed } from '@/lib/served'
import { listenerEpisodeAudio } from '@/lib/store/episodes'
import { getListener } from '@/lib/store/listeners'

type Context = RouteContext<'/api/account/audio/[id]'>

function parseEpisodeId(raw: string): number | null {
	return /^\d{1,9}$/.test(raw) ? Number(raw) : null
}

async function serve({ params }: Context, operation: 'get' | 'head'): Promise<Response> {
	const listenerId = await sessionListenerId()
	if (listenerId === null) {
		return new Response('Unauthorized', { status: 401, headers: { 'content-type': 'text/plain' } })
	}
	const listener = await getListener(listenerId)
	if (!listener || !isServed(listener)) {
		return new Response('Forbidden', { status: 403, headers: { 'content-type': 'text/plain' } })
	}
	const { id } = await params
	const episodeId = parseEpisodeId(id)
	const url = episodeId === null ? null : await listenerEpisodeAudio(listenerId, episodeId)
	if (episodeId === null || !url) {
		return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain' } })
	}
	return new Response(null, {
		status: 302,
		headers: {
			location: await signedAudioUrl(url, operation),
			'cache-control': 'no-store',
			'referrer-policy': 'no-referrer',
		},
	})
}

export function GET(_request: Request, context: Context): Promise<Response> {
	return serve(context, 'get')
}

export function HEAD(_request: Request, context: Context): Promise<Response> {
	return serve(context, 'head')
}
