import { signedAudioUrl } from '@/lib/blob'
import { checkShare } from '@/lib/share-access'
import { sharedEpisodeAudio } from '@/lib/store/episode-shares'

type Context = RouteContext<'/api/share/[shareId]/audio'>

async function serve(
	request: Request,
	{ params }: Context,
	operation: 'get' | 'head'
): Promise<Response> {
	const { shareId } = await params
	const url = await checkShare(request, shareId, sharedEpisodeAudio)
	if (url instanceof Response) return url
	return new Response(null, {
		status: 302,
		headers: {
			location: await signedAudioUrl(url, operation),
			'cache-control': 'no-store',
			'referrer-policy': 'no-referrer',
		},
	})
}

export function GET(request: Request, context: Context): Promise<Response> {
	return serve(request, context, 'get')
}

export function HEAD(request: Request, context: Context): Promise<Response> {
	return serve(request, context, 'head')
}
