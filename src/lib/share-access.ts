import { isShareId } from './episode-share'
import { pause, requestIp, Throttle } from './throttle'

const MAX_MISSES = 10
const WINDOW_MS = 10 * 60 * 1000
const MISS_DELAY_MS = 500

export const shareMisses = new Throttle(MAX_MISSES, WINDOW_MS)

export type ShareAccess<T> = { found: T } | { miss: 404 | 429 }

export async function shareAccess<T>(
	ip: string,
	shareId: string,
	lookup: (shareId: string) => Promise<T | null>,
	delayMs: number = MISS_DELAY_MS
): Promise<ShareAccess<T>> {
	if (shareMisses.blocked(ip)) {
		await pause(delayMs)
		return { miss: 429 }
	}
	const found = isShareId(shareId) ? await lookup(shareId) : null
	if (found !== null) return { found }
	shareMisses.add(ip)
	await pause(delayMs)
	return { miss: 404 }
}

export async function checkShare<T>(
	request: Request,
	shareId: string,
	lookup: (shareId: string) => Promise<T | null>
): Promise<T | Response> {
	const access = await shareAccess(requestIp(request), shareId, lookup)
	if ('found' in access) return access.found
	return new Response(access.miss === 429 ? 'Too many requests' : 'Not found', {
		status: access.miss,
		headers: { 'content-type': 'text/plain' },
	})
}
