import type { Metadata } from 'next'
import Link from 'next/link'
import { formatInstant } from '@/lib/format'
import { requireSession } from '@/lib/auth'
import { recentEpisodeNotes } from '@/lib/store/feedback'
import { listProductFeedback } from '@/lib/store/product-feedback'

export const metadata: Metadata = { title: 'Feedback' }

export default async function FeedbackPage() {
	await requireSession()
	const [product, notes] = await Promise.all([listProductFeedback(200), recentEpisodeNotes(100)])
	return (
		<div className="space-y-8">
			<section className="space-y-4" aria-labelledby="product-heading">
				<h1 id="product-heading" className="text-xl font-semibold">
					Feedback
				</h1>
				{product.length === 0 ? (
					<p className="text-muted">
						No feedback yet. Listeners send it from their account, their episodes page or an agent.
					</p>
				) : (
					<div className="table-frame">
						<table className="data-table">
							<thead>
								<tr>
									<th>At</th>
									<th>From</th>
									<th>Kind</th>
									<th>Source</th>
									<th>Page</th>
									<th>Message</th>
								</tr>
							</thead>
							<tbody>
								{product.map((row) => (
									<tr key={row.id}>
										<td className="whitespace-nowrap">{formatInstant(row.created_at)}</td>
										<td>
											{row.listener_id === null ? (
												<span className="text-muted">deleted</span>
											) : (
												<Link href={`/admin/listeners/${row.listener_id}`}>
													{row.listener_email ?? `Listener ${row.listener_id}`}
												</Link>
											)}
										</td>
										<td className="font-mono text-xs">{row.kind}</td>
										<td className="font-mono text-xs">{row.source}</td>
										<td className="font-mono text-xs">{row.page ?? ''}</td>
										<td className="break-words whitespace-pre-wrap">{row.message}</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)}
			</section>

			<section className="space-y-4" aria-labelledby="notes-heading">
				<h2 id="notes-heading" className="text-lg font-semibold">
					Episode notes
				</h2>
				{notes.length === 0 ? (
					<p className="text-muted">No episode notes yet.</p>
				) : (
					<div className="table-frame">
						<table className="data-table">
							<thead>
								<tr>
									<th>At</th>
									<th>Listener</th>
									<th>Episode</th>
									<th>Listened</th>
									<th>Useful</th>
									<th>Note</th>
								</tr>
							</thead>
							<tbody>
								{notes.map((row) => (
									<tr key={row.id}>
										<td className="whitespace-nowrap">{formatInstant(row.created_at)}</td>
										<td>{row.listener_name}</td>
										<td className="whitespace-nowrap">
											<Link href={`/admin/episodes/${row.episode_id}`}>{row.published_on}</Link>
										</td>
										<td>{row.listened}</td>
										<td>{row.useful ?? ''}</td>
										<td className="break-words whitespace-pre-wrap">{row.note}</td>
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
