'use client'

import { useState } from 'react'
import { CopyButton } from './copy-button'

type ClientId = 'claude-code' | 'cursor' | 'claude'

const CLIENTS: readonly { id: ClientId; label: string }[] = [
	{ id: 'claude-code', label: 'Claude Code' },
	{ id: 'cursor', label: 'Cursor' },
	{ id: 'claude', label: 'Claude' },
]

function Snippet({ label, value, wrap = false }: { label: string; value: string; wrap?: boolean }) {
	return (
		<div className="overflow-hidden rounded-control border border-line bg-sunken">
			<div className="flex items-center justify-between gap-2 border-b border-line px-3 py-1.5">
				<span className="font-mono text-xs text-muted">{label}</span>
				<CopyButton value={value} label={label} />
			</div>
			<pre
				className={`px-3 py-2.5 font-mono text-xs leading-relaxed ${
					wrap ? 'whitespace-pre-wrap [overflow-wrap:anywhere]' : 'overflow-x-auto whitespace-pre'
				}`}
			>
				{value}
			</pre>
		</div>
	)
}

export function mcpUrl(origin: string): string {
	return `${origin}/api/mcp`
}

export function AgentSetup({ origin }: { origin: string }) {
	const [client, setClient] = useState<ClientId>('claude-code')
	const url = mcpUrl(origin)
	const cursor = JSON.stringify({ mcpServers: { diffcast: { url } } }, null, 2)

	return (
		<div className="space-y-3 text-sm">
			<div
				role="tablist"
				aria-label="Agent client"
				className="inline-flex rounded-control border border-line bg-sunken p-0.5"
			>
				{CLIENTS.map((item) => {
					const selected = client === item.id
					return (
						<button
							key={item.id}
							type="button"
							role="tab"
							aria-selected={selected}
							onClick={() => setClient(item.id)}
							className={`cursor-pointer rounded-[4px] px-3 py-1.5 text-xs font-medium select-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg ${
								selected
									? 'bg-surface text-fg shadow-xs'
									: 'text-muted [@media(hover:hover)]:hover:text-fg'
							}`}
						>
							{item.label}
						</button>
					)
				})}
			</div>

			{client === 'claude-code' && (
				<div className="space-y-2">
					<Snippet
						label="Claude Code command"
						value={`claude mcp add --transport http diffcast ${url}`}
						wrap
					/>
					<p className="text-muted">
						Then run <code className="font-mono text-xs text-fg">/mcp</code> and choose
						Authenticate.
					</p>
				</div>
			)}

			{client === 'cursor' && (
				<div className="space-y-2">
					<Snippet label="Cursor configuration" value={cursor} />
					<p className="text-muted">
						Add to <code className="font-mono text-xs text-fg">.cursor/mcp.json</code>, then press
						Connect in Cursor&apos;s MCP settings.
					</p>
				</div>
			)}

			{client === 'claude' && (
				<div className="space-y-2">
					<Snippet label="MCP server URL" value={url} wrap />
					<p className="text-muted">
						Settings, Connectors, Add custom connector. Name it Diffcast and paste the URL.
					</p>
				</div>
			)}
		</div>
	)
}
