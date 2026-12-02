'use client'

import {
	SegmentedControl,
	SegmentedControlIndicator,
	SegmentedControlItem,
} from '@ui-sdk/react/segmented-control'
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
		<div className="overflow-hidden rounded-control border border-[#23232c] bg-[#0b0b0e] text-[#f4f4f6]">
			<div className="flex items-center justify-between gap-2 border-b border-[#23232c] px-3 py-1.5">
				<span className="font-mono text-xs text-[#8e8e99]">{label}</span>
				<CopyButton
					value={value}
					label={label}
					className="h-7! border-[#32323d]! bg-[#16161c]! px-2.5! text-[#fafafa]! hover:border-[#6b6b78]!"
				/>
			</div>
			<pre
				className={`px-3 py-3 font-mono text-xs leading-relaxed ${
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
			<SegmentedControl
				aria-label="Agent client"
				value={client}
				onValueChange={(value) => {
					if (value) setClient(value)
				}}
			>
				<SegmentedControlIndicator />
				{CLIENTS.map((item) => (
					<SegmentedControlItem key={item.id} value={item.id}>
						{item.label}
					</SegmentedControlItem>
				))}
			</SegmentedControl>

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
