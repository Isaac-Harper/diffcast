import type { Metadata } from 'next'
import Link from 'next/link'
import { AgentSetup } from '../components/agent-setup'
import { SessionHeader } from '../components/session-chrome'
import { SiteFooter } from '../components/site-chrome'
import { SITE_URL } from '@/lib/site'

export const metadata: Metadata = {
	title: 'Connect your agent',
	description: 'Connect Claude Code, Cursor or claude.ai so your episodes follow your work.',
	alternates: { canonical: '/agents' },
}

const TOOLS = [
	{
		name: 'push_context',
		does: 'Saves what you are working on: a project alias, its packages, the topics it touches and a one line summary. The next episode uses them.',
	},
	{ name: 'list_context', does: 'Shows the work context Diffcast holds for you.' },
	{ name: 'clear_context', does: 'Deletes the work context for one project, or all of it.' },
	{ name: 'get_interests', does: 'Reads your interests, with their takes and notes.' },
	{ name: 'set_interests', does: 'Replaces your interest list.' },
	{ name: 'add_interest', does: 'Adds one interest.' },
	{ name: 'remove_interest', does: 'Removes one interest.' },
	{ name: 'get_schedule', does: 'Reads the days you get episodes and your time zone.' },
	{ name: 'set_days', does: 'Changes the days you get episodes.' },
	{
		name: 'get_latest_episode',
		does: 'Reads your newest episode: title, summary, segments and their sources.',
	},
	{ name: 'list_episodes', does: 'Reads up to 14 recent episodes.' },
	{
		name: 'send_feedback',
		does: 'Sends a bug, an idea or other feedback, and can rate one episode up or down.',
	},
] as const

const CANNOT = [
	'See or change billing, your email or your feed link.',
	'Read episode audio or full transcripts.',
	'Do anything once you disconnect it, or while your subscription is not active.',
] as const

export default function AgentsPage() {
	return (
		<>
			<SessionHeader />
			<main
				id="content"
				tabIndex={-1}
				className="mx-auto w-full max-w-2xl px-5 py-14 outline-none sm:px-8 sm:py-20"
			>
				<p className="font-mono text-sm text-muted">Remote MCP server</p>
				<h1 className="mt-3 text-title font-semibold text-balance">Connect your agent</h1>
				<p className="mt-5 text-lg leading-8 text-pretty text-muted">
					Your coding agent can tell Diffcast what you are working on, so tomorrow&apos;s episode
					covers it. Work context adds to what you follow; it does not replace it.
				</p>

				<section className="mt-12 space-y-4">
					<h2 className="text-xl font-semibold tracking-tight">Set it up</h2>
					<p className="leading-7 text-pretty">
						Needs an active subscription. The first connection opens Diffcast in your browser to ask
						permission.
					</p>
					<div className="rounded-card border border-line bg-surface p-6">
						<AgentSetup origin={SITE_URL} />
					</div>
				</section>

				<section className="mt-12 space-y-4">
					<h2 className="text-xl font-semibold tracking-tight">What your agent can do</h2>
					<div className="table-frame">
						<table className="data-table">
							<thead>
								<tr>
									<th>Tool</th>
									<th>What it does</th>
								</tr>
							</thead>
							<tbody>
								{TOOLS.map((tool) => (
									<tr key={tool.name}>
										<td className="font-mono text-xs whitespace-nowrap">{tool.name}</td>
										<td className="text-pretty">{tool.does}</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
					<h3 className="pt-2 font-medium">It cannot</h3>
					<ul className="space-y-1.5 text-pretty">
						{CANNOT.map((item) => (
							<li key={item} className="flex gap-3">
								<span aria-hidden="true" className="font-mono text-del select-none">
									-
								</span>
								<span>{item}</span>
							</li>
						))}
					</ul>
				</section>

				<section className="mt-12 space-y-4 leading-7 text-pretty">
					<h2 className="text-xl font-semibold tracking-tight">What it stores</h2>
					<p>
						Work context is the project alias, up to 200 package names, up to 20 topics and a
						summary of at most 300 characters. Each entry is kept for 30 days from its last update
						and then purged automatically. Your agent can clear it at any time with clear_context.
					</p>
					<p>
						Project names and summaries are never sent to the writing service and never spoken or
						written in an episode. The research and writing services only see the packages and
						topics under &quot;private project 1&quot; and similar, and a script that names a
						project or org alias is rejected and rewritten.
					</p>
					<p>
						At most 60 pushes a day. Common secret patterns and SQL/code snippets are rejected;
						avoid sending private client names or credentials.
					</p>
				</section>

				<section className="mt-12 space-y-4 leading-7 text-pretty">
					<h2 className="text-xl font-semibold tracking-tight">Disconnecting</h2>
					<p>
						Open{' '}
						<Link href="/account" className="font-medium">
							your account
						</Link>{' '}
						and press Disconnect next to the agent under Connected agents. Access stops at once.
					</p>
				</section>
			</main>
			<SiteFooter />
		</>
	)
}
