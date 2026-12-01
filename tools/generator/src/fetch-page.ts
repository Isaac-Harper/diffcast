import { lookup as dnsLookup } from 'node:dns'
import type { LookupAddress } from 'node:dns'
import { lookup as dnsLookupPromise } from 'node:dns/promises'
import { request as httpRequest } from 'node:http'
import type { IncomingMessage } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { BlockList, isIP } from 'node:net'
import type { LookupFunction } from 'node:net'
import { Readability } from '@mozilla/readability'
import { parseHTML } from 'linkedom'

export const PAGE_TEXT_LIMIT = 6000
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024
const FETCH_TIMEOUT_MS = 20 * 1000
const MAX_REDIRECTS = 5

export type FetchedPage = { url: string; title: string; text: string; truncated: boolean }

export type HostResolver = (hostname: string) => Promise<string[]>

const blocked = new BlockList()
for (const [network, prefix] of [
	['0.0.0.0', 8],
	['10.0.0.0', 8],
	['100.64.0.0', 10],
	['127.0.0.0', 8],
	['169.254.0.0', 16],
	['172.16.0.0', 12],
	['192.0.0.0', 24],
	['192.0.2.0', 24],
	['192.88.99.0', 24],
	['192.168.0.0', 16],
	['198.18.0.0', 15],
	['198.51.100.0', 24],
	['203.0.113.0', 24],
	['224.0.0.0', 4],
	['240.0.0.0', 4],
] as const) {
	blocked.addSubnet(network, prefix, 'ipv4')
}
for (const [network, prefix] of [
	['::', 128],
	['::1', 128],
	['64:ff9b::', 96],
	['100::', 64],
	['2001::', 23],
	['2001:db8::', 32],
	['2002::', 16],
	['fc00::', 7],
	['fe80::', 10],
	['ff00::', 8],
] as const) {
	blocked.addSubnet(network, prefix, 'ipv6')
}

const globalUnicast = new BlockList()
globalUnicast.addSubnet('2000::', 3, 'ipv6')

const MAPPED_IPV4 = /^::ffff:(?:0:)?(\d{1,3}(?:\.\d{1,3}){3})$/i

const resolveHost: HostResolver = async (hostname) =>
	(await dnsLookupPromise(hostname, { all: true })).map((entry) => entry.address)

export function isPrivateAddress(address: string): boolean {
	const family = isIP(address)
	if (family === 0) return true
	if (family === 4) return blocked.check(address, 'ipv4')
	const mapped = MAPPED_IPV4.exec(address)?.[1]
	if (mapped !== undefined) return isPrivateAddress(mapped)
	if (/^::ffff:/i.test(address)) return true
	return blocked.check(address, 'ipv6') || !globalUnicast.check(address, 'ipv6')
}

function makeGuardedLookup(resolve: HostResolver): LookupFunction {
	if (resolve === resolveHost) {
		return (hostname, options, callback) => {
			dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
				if (error) {
					callback(error, '', 0)
					return
				}
				const list = addresses as LookupAddress[]
				if (list.length === 0 || list.some((entry) => isPrivateAddress(entry.address))) {
					callback(new Error(`refusing a private host: ${hostname}`), '', 0)
					return
				}
				if (options.all) {
					callback(null, list)
					return
				}
				const first = list[0] as LookupAddress
				callback(null, first.address, first.family)
			})
		}
	}
	return (hostname, options, callback) => {
		resolve(hostname)
			.then((addresses) => {
				const list: LookupAddress[] = addresses.map((address) => ({
					address,
					family: isIP(address) === 6 ? 6 : 4,
				}))
				if (list.length === 0 || list.some((entry) => isPrivateAddress(entry.address))) {
					callback(new Error(`refusing a private host: ${hostname}`), '', 0)
					return
				}
				if (options.all) {
					callback(null, list)
					return
				}
				const first = list[0] as LookupAddress
				callback(null, first.address, first.family)
			})
			.catch((error: unknown) => {
				callback(error instanceof Error ? error : new Error(String(error)), '', 0)
			})
	}
}

export async function checkPublicUrl(
	raw: string,
	resolve: HostResolver = resolveHost
): Promise<URL> {
	let url: URL
	try {
		url = new URL(raw)
	} catch {
		throw new Error(`not a valid url: ${raw}`)
	}
	if (url.protocol !== 'http:' && url.protocol !== 'https:') {
		throw new Error(`only http and https urls can be fetched, not ${url.protocol}`)
	}
	if (url.username || url.password) throw new Error('urls with credentials are not fetched')
	const hostname = url.hostname.replace(/^\[|\]$/g, '')
	if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local')) {
		throw new Error(`refusing a private host: ${hostname}`)
	}
	const addresses = isIP(hostname) ? [hostname] : await resolve(hostname)
	if (addresses.length === 0 || addresses.some(isPrivateAddress)) {
		throw new Error(`refusing a private host: ${hostname}`)
	}
	return url
}

export function readableText(html: string, url: string): { title: string; text: string } {
	const { document } = parseHTML(html)
	const title = document.querySelector('title')?.textContent?.trim() ?? ''
	const article = new Readability(
		document as unknown as ConstructorParameters<typeof Readability>[0]
	).parse()
	const text = article?.textContent ?? document.body?.textContent ?? ''
	return {
		title: article?.title?.trim() || title || url,
		text: text
			.replace(/[ \t\u00A0]+/g, ' ')
			.replace(/\s*\n\s*/g, '\n')
			.trim(),
	}
}

export function truncateText(
	text: string,
	limit: number = PAGE_TEXT_LIMIT
): { text: string; truncated: boolean } {
	if (text.length <= limit) return { text, truncated: false }
	return { text: text.slice(0, limit), truncated: true }
}

type HopResponse = {
	status: number
	location: string | null
	contentType: string
	body: string
}

function requestHop(url: URL, lookup: LookupFunction, deadlineMs: number): Promise<HopResponse> {
	return new Promise((resolve, reject) => {
		let settled = false
		const finish = (outcome: () => void) => {
			if (settled) return
			settled = true
			clearTimeout(timer)
			outcome()
		}
		const fail = (error: unknown) =>
			finish(() => reject(error instanceof Error ? error : new Error(String(error))))
		const transport = url.protocol === 'https:' ? httpsRequest : httpRequest
		const outgoing = transport(
			url,
			{
				method: 'GET',
				lookup,
				headers: {
					'user-agent': 'Mozilla/5.0 (compatible; diffcast-research/1.0)',
					accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5',
				},
			},
			(response: IncomingMessage) => {
				const status = response.statusCode ?? 0
				const rawLocation = response.headers['location']
				const location = typeof rawLocation === 'string' ? rawLocation : null
				const rawType = response.headers['content-type']
				const contentType = typeof rawType === 'string' ? rawType : ''
				if (status >= 300 && status < 400 && location) {
					response.resume()
					outgoing.destroy()
					finish(() => resolve({ status, location, contentType, body: '' }))
					return
				}
				const chunks: Buffer[] = []
				let total = 0
				response.on('data', (chunk: Buffer) => {
					total += chunk.byteLength
					if (total > MAX_RESPONSE_BYTES) {
						outgoing.destroy()
						finish(() =>
							resolve({
								status,
								location,
								contentType,
								body: new TextDecoder().decode(Buffer.concat(chunks)),
							})
						)
						return
					}
					chunks.push(chunk)
				})
				response.on('end', () => {
					finish(() =>
						resolve({
							status,
							location,
							contentType,
							body: new TextDecoder().decode(Buffer.concat(chunks)),
						})
					)
				})
				response.on('error', fail)
			}
		)
		const timer = setTimeout(() => {
			outgoing.destroy()
			fail(new Error(`fetch timed out after ${deadlineMs}ms: ${url}`))
		}, deadlineMs)
		outgoing.on('error', fail)
		outgoing.end()
	})
}

export async function fetchPage(
	raw: string,
	resolve: HostResolver = resolveHost
): Promise<FetchedPage> {
	let url = await checkPublicUrl(raw, resolve)
	const lookup = makeGuardedLookup(resolve)
	const deadline = Date.now() + FETCH_TIMEOUT_MS
	for (let redirects = 0; ; redirects++) {
		const remaining = deadline - Date.now()
		if (remaining <= 0) throw new Error(`fetch timed out: ${url}`)
		const response = await requestHop(url, lookup, remaining)
		if (response.status >= 300 && response.status < 400 && response.location) {
			if (redirects >= MAX_REDIRECTS) throw new Error(`too many redirects from ${raw}`)
			url = await checkPublicUrl(new URL(response.location, url).toString(), resolve)
			continue
		}
		if (response.status < 200 || response.status >= 300) {
			throw new Error(`${url} answered ${response.status}`)
		}
		if (!/text\/|html|xml|json/.test(response.contentType)) {
			throw new Error(`${url} is ${response.contentType || 'of unknown type'}, not text`)
		}
		const page = /html|xml/.test(response.contentType)
			? readableText(response.body, url.toString())
			: { title: url.toString(), text: response.body.trim() }
		if (!page.text) throw new Error(`${url} has no readable text`)
		return { url: url.toString(), title: page.title, ...truncateText(page.text) }
	}
}
