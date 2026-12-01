import { CopyButton } from './copy-button'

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
	const url = mcpUrl(origin)
	const cursor = JSON.stringify({ mcpServers: { diffcast: { url } } }, null, 2)
	return (
		<div className="space-y-5 text-sm">
			<div className="space-y-2">
				<h3 className="font-medium">Claude Code</h3>
				<Snippet
					label="Claude Code command"
					value={`claude mcp add --transport http diffcast ${url}`}
					wrap
				/>
				<p className="text-muted">
					Then run <code className="font-mono text-xs text-fg">/mcp</code> in Claude Code and choose
					Authenticate.
				</p>
			</div>
			<div className="space-y-2">
				<h3 className="font-medium">Cursor</h3>
				<p className="text-muted">
					Add this to <code className="font-mono text-xs text-fg">.cursor/mcp.json</code> (or the
					global ~/.cursor/mcp.json), then press Connect next to Diffcast in Cursor’s MCP settings.
				</p>
				<Snippet label="Cursor configuration" value={cursor} />
			</div>
			<div className="space-y-2">
				<h3 className="font-medium">Claude desktop and claude.ai</h3>
				<p className="text-muted">
					Settings, Connectors, Add custom connector. Name it Diffcast and paste the URL.
				</p>
				<Snippet label="MCP server URL" value={url} wrap />
			</div>
		</div>
	)
}
