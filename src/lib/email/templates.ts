import { SITE_URL } from '../site'
import type { EmailMessage } from './mailer'

function escapeHtml(value: string): string {
	return value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
}

type Block = { kind: 'paragraph'; text: string } | { kind: 'link'; label: string; url: string }

function paragraph(text: string): Block {
	return { kind: 'paragraph', text }
}

function link(label: string, url: string): Block {
	return { kind: 'link', label, url }
}

const FOOTER = `Diffcast. What changed since yesterday. ${SITE_URL.replace('https://', '')}`

const BAR = 'height:3px;font-size:0;line-height:0;border-radius:1px'

const MARK = `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px;border-collapse:collapse"><tr><td style="width:16px;padding:0 10px 0 0;vertical-align:middle"><table role="presentation" width="16" cellpadding="0" cellspacing="0" style="width:16px;border-collapse:collapse"><tr><td style="width:62%;background:#b0271f;${BAR}">&nbsp;</td><td style="width:38%;${BAR}">&nbsp;</td></tr><tr><td colspan="2" style="height:3px;font-size:0;line-height:0">&nbsp;</td></tr><tr><td colspan="2" style="background:#136c39;${BAR}">&nbsp;</td></tr></table></td><td style="vertical-align:middle;font-family:ui-monospace,Menlo,monospace;font-size:16px;font-weight:600;letter-spacing:-0.03em;color:#111415">diffcast</td></tr></table>`

function renderText(blocks: Block[]): string {
	const body = blocks
		.map((block) => (block.kind === 'paragraph' ? block.text : `${block.label}:\n${block.url}`))
		.join('\n\n')
	return `${body}\n\n--\n${FOOTER}\n`
}

function renderHtml(heading: string, blocks: Block[]): string {
	const body = blocks
		.map((block) =>
			block.kind === 'paragraph'
				? `<p style="margin:0 0 16px;line-height:1.6">${escapeHtml(block.text)}</p>`
				: `<p style="margin:0 0 4px;font-family:ui-monospace,Menlo,monospace;font-size:12px;color:#565d62">${escapeHtml(block.label)}</p><p style="margin:0 0 16px;font-family:ui-monospace,Menlo,monospace;font-size:13px;word-break:break-all"><a href="${escapeHtml(block.url)}" style="color:#111415">${escapeHtml(block.url)}</a></p>`
		)
		.join('')
	return `<!doctype html><html><body style="margin:0;background:#f8f9f9;color:#111415;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:15px"><div style="max-width:560px;margin:0 auto;padding:32px 20px">${MARK}<div style="background:#fff;border:1px solid #e1e4e5;border-radius:10px;padding:24px"><h1 style="margin:0 0 16px;font-size:20px">${escapeHtml(heading)}</h1>${body}</div><p style="margin:24px 0 0;font-size:12px;color:#565d62">${escapeHtml(FOOTER)}</p></div></body></html>`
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
		link('Your feed URL', input.feedUrl),
		paragraph(
			'Paste it into Apple Podcasts (Library, the ••• menu, Follow a Show by URL), Overcast (+, Add URL) or Pocket Casts (Search, then paste).'
		),
		paragraph(`First episode: ${input.firstEpisode}.`),
		link('Your episodes', input.pageUrl),
		paragraph(
			'Keep both links private. To change interests, days or billing, sign in with this address:'
		),
		link('Sign in', `${SITE_URL}/signin`),
	])
}

export function signInEmail(input: { to: string; url: string }): EmailMessage {
	return message(input.to, 'Your Diffcast sign in link', 'Sign in to Diffcast', [
		paragraph('Open this link to sign in. It works once and expires in 30 minutes.'),
		link('Sign in', input.url),
		paragraph('If you did not ask for this, ignore this email. Nothing changes.'),
	])
}

export function subscriptionEndedEmail(input: { to: string }): EmailMessage {
	return message(input.to, 'Your Diffcast subscription has ended', 'Your subscription has ended', [
		paragraph('New episodes have stopped. Your interests and past episodes are kept.'),
		paragraph('To come back, start a new subscription:'),
		link('Start again', `${SITE_URL}/start`),
		paragraph('If this is a mistake, reply.'),
	])
}
