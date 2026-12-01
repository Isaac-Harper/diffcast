import { parseBrowserEvent } from '@/lib/events'
import { recordEvent } from '@/lib/store/events'
import { consumeDurableLimit } from '@/lib/store/rate-limit'
import { Throttle, requestIp } from '@/lib/throttle'

const WINDOW_MS = 10 * 60_000
const MAX_EVENTS = 30
const browserEvents = new Throttle(MAX_EVENTS, WINDOW_MS)

function isCrossSite(request: Request): boolean {
	const secFetchSite = request.headers.get('sec-fetch-site')
	if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
		return true
	}
	const origin = request.headers.get('origin')
	if (origin) {
		try {
			if (new URL(origin).origin !== new URL(request.url).origin) return true
		} catch {
			return true
		}
	}
	return false
}

export async function POST(request: Request): Promise<Response> {
	if (isCrossSite(request)) return new Response(null, { status: 403 })
	const ip = requestIp(request)
	if (browserEvents.blocked(ip)) return new Response(null, { status: 429 })
	const kind = parseBrowserEvent(await request.json().catch(() => null))
	if (kind === null) return new Response(null, { status: 400 })
	browserEvents.add(ip)
	if (await consumeDurableLimit(`events:${ip}`, MAX_EVENTS, WINDOW_MS)) {
		return new Response(null, { status: 429 })
	}
	await recordEvent(kind)
	return new Response(null, { status: 204 })
}
