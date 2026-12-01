import type { Metadata } from 'next'
import Link from 'next/link'
import { requireSession } from '@/lib/auth'
import { formatInstant } from '@/lib/format'
import { listAdminMcpGrants } from '@/lib/store/oauth'
import { listAdminWorkContextSummary } from '@/lib/store/work-context'

export const metadata: Metadata = { title: 'MCP' }

export default async function McpAdminPage() {
	await requireSession()
	const [grants, contexts] = await Promise.all([
		listAdminMcpGrants(),
		listAdminWorkContextSummary(),
	])

	return (
		<div className="space-y-8">
			<header className="space-y-1">
				<h1 className="text-xl font-semibold">MCP &amp; connected agents</h1>
				<p className="text-sm text-muted">
					Active OAuth grants and work context metadata across listeners. Private project names and
					summaries are omitted.
				</p>
			</header>

			<section className="space-y-3" aria-labelledby="grants-heading">
				<h2 id="grants-heading" className="text-lg font-semibold">
					Connected agents ({grants.length})
				</h2>
				{grants.length === 0 ? (
					<p className="text-sm text-muted">No active OAuth grants.</p>
				) : (
					<div className="table-frame">
						<table className="data-table">
							<thead>
								<tr>
									<th>Listener</th>
									<th>Client</th>
									<th>Scope</th>
									<th>Connected</th>
									<th>Last used</th>
								</tr>
							</thead>
							<tbody>
								{grants.map((grant) => (
									<tr key={grant.id}>
										<td>
											<Link href={`/admin/listeners/${grant.listenerId}`} className="underline">
												{grant.listenerName}
											</Link>
										</td>
										<td>{grant.clientName}</td>
										<td className="font-mono text-xs">{grant.scope}</td>
										<td className="whitespace-nowrap">{formatInstant(grant.createdAt)}</td>
										<td className="whitespace-nowrap">{formatInstant(grant.lastUsedAt)}</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)}
			</section>

			<section className="space-y-3" aria-labelledby="context-heading">
				<h2 id="context-heading" className="text-lg font-semibold">
					Work context activity ({contexts.length})
				</h2>
				{contexts.length === 0 ? (
					<p className="text-sm text-muted">No active work context stored.</p>
				) : (
					<div className="table-frame">
						<table className="data-table">
							<thead>
								<tr>
									<th>Listener</th>
									<th>Projects</th>
									<th>Packages</th>
									<th>Topics</th>
									<th>Pushes today</th>
									<th>Last updated</th>
								</tr>
							</thead>
							<tbody>
								{contexts.map((row) => (
									<tr key={row.listenerId}>
										<td>
											<Link href={`/admin/listeners/${row.listenerId}`} className="underline">
												{row.listenerName}
											</Link>
										</td>
										<td className="tabular-nums">{row.projectCount}</td>
										<td className="tabular-nums">{row.packageCount}</td>
										<td className="tabular-nums">{row.topicCount}</td>
										<td className="tabular-nums">{row.pushesToday}</td>
										<td className="whitespace-nowrap">{formatInstant(row.lastUpdatedAt)}</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)}
			</section>
		</div>
	)
}
