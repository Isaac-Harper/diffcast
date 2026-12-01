import { connection } from 'next/server'
import { describeNextEpisode, nextEpisode } from '@/lib/next-episode'
import { isServed } from '@/lib/served'
import type { Billing } from '@/lib/served'

export interface ScheduledListener extends Billing {
	timezone: string
	days: number[]
}

export async function NextEpisode({
	listener,
	latestEpisodeDate,
	label,
	compact = false,
}: {
	listener: ScheduledListener
	latestEpisodeDate: string | null
	label: string
	compact?: boolean
}) {
	if (!isServed(listener)) {
		return (
			<p className="text-sm text-del">
				New episodes are paused until your plan is active. Your interests, stack and past episodes
				are kept.
			</p>
		)
	}
	await connection()
	const now = new Date()
	const next = nextEpisode(now, listener.timezone, listener.days, latestEpisodeDate)
	const summary = describeNextEpisode(now, next, listener.timezone)
	if (compact) {
		return (
			<p className="text-sm text-muted">
				<span className="font-mono text-xs">{label}</span>
				<span aria-hidden="true"> · </span>
				<span className="text-fg">{summary}</span>
			</p>
		)
	}
	return (
		<p className="space-y-1">
			<span className="block font-mono text-xs text-muted">{label}</span>
			<span className="block text-lg font-semibold text-balance">{summary}</span>
		</p>
	)
}

export function InterestChips({ interests }: { interests: readonly string[] }) {
	if (interests.length === 0) {
		return (
			<p className="text-muted">
				Every interest is paused, so episodes cover the day&apos;s biggest general news.
			</p>
		)
	}
	return (
		<>
			<p className="text-muted">Interests</p>
			<ul className="flex flex-wrap gap-2">
				{interests.map((topic) => (
					<li
						key={topic}
						className="rounded-control border border-line bg-sunken px-2.5 py-1 font-mono text-xs"
					>
						{topic}
					</li>
				))}
			</ul>
		</>
	)
}
