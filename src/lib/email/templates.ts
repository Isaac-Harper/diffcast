import { SITE_URL } from '../site'
import type { EmailMessage } from './mailer'

function escapeHtml(value: string): string {
	return value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
}

type Block =
	| { kind: 'paragraph'; text: string }
	| { kind: 'link'; label: string; url: string }
	| { kind: 'button'; label: string; url: string }
	| { kind: 'code'; label: string; value: string }
	| { kind: 'otp'; value: string }

function paragraph(text: string): Block {
	return { kind: 'paragraph', text }
}

function link(label: string, url: string): Block {
	return { kind: 'link', label, url }
}

function button(label: string, url: string): Block {
	return { kind: 'button', label, url }
}

function code(label: string, value: string): Block {
	return { kind: 'code', label, value }
}

function otp(value: string): Block {
	return { kind: 'otp', value }
}

const FOOTER = `Diffcast. What changed since yesterday. ${SITE_URL.replace('https://', '')}`

const BAR = 'height:3px;font-size:0;line-height:0;border-radius:1px'

const MARK = `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px;border-collapse:collapse"><tr><td style="width:16px;padding:0 10px 0 0;vertical-align:middle"><table role="presentation" width="16" cellpadding="0" cellspacing="0" style="width:16px;border-collapse:collapse"><tr><td style="width:62%;background:#b0271f;${BAR}">&nbsp;</td><td style="width:38%;${BAR}">&nbsp;</td></tr><tr><td colspan="2" style="height:3px;font-size:0;line-height:0">&nbsp;</td></tr><tr><td colspan="2" style="background:#136c39;${BAR}">&nbsp;</td></tr></table></td><td class="dc-wordmark" style="vertical-align:middle;font-family:ui-monospace,Menlo,monospace;font-size:16px;font-weight:600;letter-spacing:-0.03em;color:#111415">diffcast</td></tr></table>`

const STYLES = `<style>:root{color-scheme:light dark}@media (prefers-color-scheme:dark){body{background:#0e1011!important;color:#eceeef!important}.dc-card{background:#15181a!important;border-color:#272c2f!important}.dc-muted{color:#a0a7ac!important}.dc-code{background:#1c2022!important;border-color:#272c2f!important;color:#eceeef!important}.dc-btn{background:#eceeef!important;color:#0e1011!important}.dc-link,.dc-wordmark{color:#eceeef!important}}</style>`

function renderText(blocks: Block[]): string {
	const body = blocks
		.map((block) => {
			if (block.kind === 'paragraph') return block.text
			if (block.kind === 'otp') return `Sign in code: ${block.value}`
			if (block.kind === 'code') return `${block.label}:\n${block.value}`
			return `${block.label}:\n${block.url}`
		})
		.join('\n\n')
	return `${body}\n\n--\n${FOOTER}\n`
}

function renderHtml(heading: string, blocks: Block[]): string {
	const body = blocks
		.map((block) => {
			if (block.kind === 'paragraph') {
				return `<p style="margin:0 0 16px;line-height:1.6">${escapeHtml(block.text)}</p>`
			}
			if (block.kind === 'otp') {
				const spaced = `${block.value.slice(0, 3)} ${block.value.slice(3)}`
				return `<p class="dc-code" style="margin:0 0 18px;padding:14px 16px;background:#eff1f1;border:1px solid #e1e4e5;border-radius:8px;font-family:ui-monospace,Menlo,monospace;font-size:26px;font-weight:600;letter-spacing:0.18em;text-align:center;color:#111415">${escapeHtml(spaced)}</p>`
			}
			if (block.kind === 'button') {
				return `<p style="margin:0 0 18px"><a class="dc-btn" href="${escapeHtml(block.url)}" style="display:inline-block;padding:11px 18px;background:#111415;color:#ffffff;border-radius:6px;text-decoration:none;font-weight:500;font-size:15px">${escapeHtml(block.label)}</a></p>`
			}
			if (block.kind === 'code') {
				return `<p class="dc-muted" style="margin:0 0 4px;font-family:ui-monospace,Menlo,monospace;font-size:12px;color:#565d62">${escapeHtml(block.label)}</p><p class="dc-code" style="margin:0 0 16px;padding:10px 12px;background:#eff1f1;border:1px solid #e1e4e5;border-radius:6px;font-family:ui-monospace,Menlo,monospace;font-size:13px;word-break:break-all;color:#111415">${escapeHtml(block.value)}</p>`
			}
			return `<p class="dc-muted" style="margin:0 0 4px;font-family:ui-monospace,Menlo,monospace;font-size:12px;color:#565d62">${escapeHtml(block.label)}</p><p style="margin:0 0 16px;font-family:ui-monospace,Menlo,monospace;font-size:13px;word-break:break-all"><a class="dc-link" href="${escapeHtml(block.url)}" style="color:#111415">${escapeHtml(block.url)}</a></p>`
		})
		.join('')
	return `<!doctype html><html><head><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">${STYLES}</head><body style="margin:0;background:#f8f9f9;color:#111415;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:15px"><div style="max-width:560px;margin:0 auto;padding:32px 20px">${MARK}<div class="dc-card" style="background:#fff;border:1px solid #e1e4e5;border-radius:10px;padding:24px"><h1 style="margin:0 0 16px;font-size:20px">${escapeHtml(heading)}</h1>${body}</div><p class="dc-muted" style="margin:24px 0 0;font-size:12px;color:#565d62">${escapeHtml(FOOTER)}</p></div></body></html>`
}

function message(to: string, subject: string, heading: string, blocks: Block[]): EmailMessage {
	return { to, subject, text: renderText(blocks), html: renderHtml(heading, blocks) }
}

export function welcomeEmail(input: {
	to: string
	feedUrl: string
	pageUrl: string
	firstEpisode: string
}): EmailMessage {
	return message(input.to, 'Your Diffcast feed is ready', 'Welcome to Diffcast', [
		code('Your feed URL (copy and paste into your podcast app)', input.feedUrl),
		paragraph(
			'Paste it into Apple Podcasts (Library, the ••• menu, Follow a Show by URL), Overcast (+, Add URL) or Pocket Casts (Search, then paste). Spotify does not support private RSS feeds.'
		),
		paragraph(
			`First episode: ${input.firstEpisode}. A sample episode is in your feed right away so you can test playback.`
		),
		link('Your episodes', input.pageUrl),
		paragraph(
			'Keep both links private. To listen on the web, or change interests, days or billing, sign in with this address:'
		),
		link('Sign in', `${SITE_URL}/signin`),
	])
}

export function signInEmail(input: { to: string; url: string; code?: string }): EmailMessage {
	const subject = input.code
		? `${input.code} is your Diffcast sign in code`
		: 'Your Diffcast sign in link'
	const blocks: Block[] = input.code
		? [
				paragraph('Enter this code on the sign in page (expires in 10 minutes):'),
				otp(input.code),
				paragraph('Or open this one-time link (expires in 30 minutes):'),
				button('Sign in to Diffcast', input.url),
				paragraph('If you did not ask for this, ignore this email. Nothing changes.'),
			]
		: [
				paragraph('Open this link to sign in. It works once and expires in 30 minutes.'),
				button('Sign in to Diffcast', input.url),
				paragraph('If you did not ask for this, ignore this email. Nothing changes.'),
			]
	return message(input.to, subject, 'Sign in to Diffcast', blocks)
}

export function subscriptionEndedEmail(input: { to: string }): EmailMessage {
	return message(input.to, 'Your Diffcast subscription has ended', 'Your subscription has ended', [
		paragraph('New episodes have stopped. Your interests and past episodes are kept.'),
		paragraph('To come back, start a new subscription:'),
		link('Start again', `${SITE_URL}/start`),
		paragraph('If this is a mistake, reply.'),
	])
}

export function jobFailureAlertEmail(input: {
	to: string
	listenerId: number
	date: string
	step: string
	message: string
}): EmailMessage {
	return message(
		input.to,
		`Diffcast run failed: listener ${input.listenerId} (${input.step})`,
		'Episode run failed',
		[
			paragraph(`Listener ${input.listenerId} failed at ${input.step} for ${input.date}.`),
			code('Error', input.message),
			link('Open admin runs', `${SITE_URL}/admin/runs`),
		]
	)
}

export function overdueEpisodesAlertEmail(input: {
	to: string
	overdue: readonly { listenerId: number; date: string; timezone: string }[]
}): EmailMessage {
	const summary = input.overdue
		.map((entry) => `listener ${entry.listenerId} (${entry.date}, ${entry.timezone})`)
		.join('; ')
	return message(
		input.to,
		`Diffcast overdue episodes: ${input.overdue.length} missing`,
		'Overdue episodes',
		[
			paragraph(
				`${input.overdue.length} served listener(s) are missing an episode: past 05:30 local time on a picked day, or 2 hours after signup with no first episode.`
			),
			code('Missing', summary),
			link('Open admin runs', `${SITE_URL}/admin/runs`),
		]
	)
}

export const GATEWAY_TOP_UP_URL =
	'https://vercel.com/isaacs-projects-b02601f4/~/ai-gateway?modal=top-up'

export function gatewayCreditLowEmail(input: {
	to: string
	balanceUsd: number
	tokenPassRemainingUsd: number | null
	tokenPassResetsAt: string | null
	thresholdUsd: number
	servedListeners: number
}): EmailMessage {
	const tokenPass =
		input.tokenPassRemainingUsd === null
			? 'none'
			: `$${input.tokenPassRemainingUsd.toFixed(2)}${input.tokenPassResetsAt ? `, resets ${input.tokenPassResetsAt}` : ''}`
	return message(
		input.to,
		`Diffcast gateway credit low: $${input.balanceUsd.toFixed(2)} left`,
		'Gateway credit is low',
		[
			paragraph(
				'The AI Gateway balance is below the alert threshold. Runs fail once it reaches zero.'
			),
			code(
				'Balance',
				`$${input.balanceUsd.toFixed(2)} (threshold $${input.thresholdUsd.toFixed(2)}, ${input.servedListeners} served listener(s))`
			),
			code('Token Pass remaining', tokenPass),
			link('Top up', GATEWAY_TOP_UP_URL),
		]
	)
}

export function productFeedbackAlertEmail(input: {
	to: string
	listenerId: number | null
	listenerEmail: string | null
	source: string
	kind: string
	page: string | null
	message: string
	episode: { id: number; date: string; useful: string | null } | null
}): EmailMessage {
	const who =
		input.listenerEmail ?? (input.listenerId === null ? 'unknown' : `listener ${input.listenerId}`)
	const details = [
		`From: ${who}`,
		`Kind: ${input.kind}`,
		`Source: ${input.source}`,
		`Page: ${input.page ?? 'none'}`,
		...(input.episode
			? [`Episode: ${input.episode.date} (${input.episode.useful ?? 'no rating'})`]
			: []),
	]
	return message(input.to, `Diffcast feedback (${input.kind}) from ${who}`, 'Product feedback', [
		...details.map(paragraph),
		code('Message', input.message),
		link('Open admin feedback', `${SITE_URL}/admin/feedback`),
	])
}

export function episodeNoteAlertEmail(input: {
	to: string
	listenerId: number
	listenerEmail: string | null
	source: string
	episodeId: number
	listened: string
	useful: string | null
	note: string
}): EmailMessage {
	const who = input.listenerEmail ?? `listener ${input.listenerId}`
	return message(input.to, `Diffcast episode note from ${who}`, 'Episode feedback note', [
		...[
			`From: ${who}`,
			`Source: ${input.source}`,
			`Listened: ${input.listened}`,
			`Useful: ${input.useful ?? 'no rating'}`,
		].map(paragraph),
		code('Note', input.note),
		link('Open the episode', `${SITE_URL}/admin/episodes/${input.episodeId}`),
	])
}
