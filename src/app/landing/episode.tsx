import { loadSample, SAMPLE_AUDIO_PATH } from '@/lib/sample'
import { COLUMNS } from '../components/site-chrome'
import { SamplePlayer } from './sample-player'

type Note = {
	kind: string
	heading: string
	topic: string | null
	change: { name: string; from: string; to: string } | null
	sources: { title: string; url: string | null }[]
}

type Card = {
	label: string
	date: string
	minutes: number
	title: string
	audioSeconds: number | null
	notes: Note[]
}

const EXAMPLE: Card = {
	label: 'Example notes',
	date: 'Mon, Nov 16',
	minutes: 10,
	title: 'A new open model and a vote on bike lanes',
	audioSeconds: null,
	notes: [
		{
			kind: 'news',
			heading: 'A new open weights model and what its benchmarks miss',
			topic: 'AI models and agents',
			change: null,
			sources: [
				{ title: 'The release post and model card', url: null },
				{ title: 'An independent evaluation', url: null },
			],
		},
		{
			kind: 'news',
			heading: 'What the council vote on downtown bike lanes changes',
			topic: 'Local news',
			change: null,
			sources: [
				{ title: 'Council meeting minutes', url: null },
				{ title: 'The local paper’s report', url: null },
			],
		},
		{
			kind: 'stack',
			heading: 'A Next.js patch release, and who should take it today',
			topic: null,
			change: { name: 'next', from: '16.4.5', to: '16.4.6' },
			sources: [{ title: 'Release notes, github.com/vercel/next.js', url: null }],
		},
		{
			kind: 'challenge',
			heading: 'The strongest case that coding agents pay for themselves',
			topic: 'your take: agents are overhyped',
			change: null,
			sources: [{ title: 'Two published engineering write ups', url: null }],
		},
		{
			kind: 'watch',
			heading: 'Due this week: the Fed rate decision',
			topic: 'Markets',
			change: null,
			sources: [{ title: 'FOMC meeting calendar, federalreserve.gov', url: null }],
		},
	],
}

function sampleCard(): Card | null {
	const sample = loadSample()
	if (!sample) return null
	return {
		label: 'Sample episode',
		date: new Date(`${sample.publishedOn}T00:00:00Z`).toLocaleDateString('en-US', {
			weekday: 'short',
			month: 'short',
			day: 'numeric',
			timeZone: 'UTC',
		}),
		minutes: Math.max(1, Math.round(sample.durationSeconds / 60)),
		title: sample.title,
		audioSeconds: sample.durationSeconds,
		notes: sample.segments.map((segment) => ({
			kind: segment.kind,
			heading: segment.heading,
			topic: segment.challenges ? `your take: ${segment.challenges}` : (segment.topic ?? null),
			change: null,
			sources: segment.sources,
		})),
	}
}

export function Episode() {
	const card = sampleCard() ?? EXAMPLE
	return (
		<article aria-label={card.label} className="rounded-card border border-line bg-surface">
			<header className="space-y-3 p-5 sm:p-7">
				<p className="flex flex-wrap justify-between gap-x-4 font-mono text-xs text-muted">
					<span>{card.label} · two AI hosts · every segment cited</span>
					<span>
						{card.date}
						{card.audioSeconds === null && `, ${card.minutes} min`}
					</span>
				</p>
				<h2 className="text-2xl font-semibold tracking-tight text-balance">{card.title}</h2>
				{card.audioSeconds !== null && (
					<div className="pt-2">
						<SamplePlayer src={SAMPLE_AUDIO_PATH} durationSeconds={card.audioSeconds} />
					</div>
				)}
			</header>
			<ol>
				{card.notes.map((note) => (
					<li key={note.heading} className={`${COLUMNS} border-t border-line py-4`}>
						<div className="grid gap-x-6 gap-y-1 px-5 sm:px-7 lg:grid-cols-[5rem_1fr] lg:pr-0">
							<span className="font-mono text-xs leading-6 text-muted">{note.kind}</span>
							<div className="space-y-1.5">
								<p className="leading-6 font-medium text-pretty">{note.heading}</p>
								{note.topic && <p className="font-mono text-xs text-muted">{note.topic}</p>}
								{note.change && (
									<p className="inline-flex flex-col overflow-hidden rounded-control font-mono text-xs leading-6">
										<del className="flex gap-2 bg-del-soft px-2 text-del no-underline">
											<span aria-hidden="true">-</span>
											{note.change.name} {note.change.from}
										</del>
										<ins className="flex gap-2 bg-add-soft px-2 text-add no-underline">
											<span aria-hidden="true">+</span>
											{note.change.name} {note.change.to}
										</ins>
									</p>
								)}
							</div>
						</div>
						<div className="px-5 sm:px-7 lg:pl-0">
							<ul className="mt-2 border-t border-line pt-2 text-sm leading-6 text-muted lg:mt-0 lg:border-0 lg:pt-0">
								{note.sources.map((source) => (
									<li key={source.title}>
										{source.url ? (
											<a
												href={source.url}
												rel="noreferrer"
												className="text-muted underline underline-offset-4 hover:text-fg"
											>
												{source.title}
											</a>
										) : (
											source.title
										)}
									</li>
								))}
							</ul>
						</div>
					</li>
				))}
			</ol>
		</article>
	)
}
