import { loadSample, SAMPLE_AUDIO_PATH } from '@/lib/sample'

type Note = {
	kind: string
	heading: string
	topic: string | null
	sources: { title: string; url: string | null }[]
}

type Card = {
	label: string
	date: string
	minutes: number
	title: string
	hasAudio: boolean
	notes: Note[]
}

const EXAMPLE: Card = {
	label: 'Example notes',
	date: 'Mon, Nov 16',
	minutes: 10,
	title: 'A new open model, a registry compromise and one change in your stack',
	hasAudio: false,
	notes: [
		{
			kind: 'news',
			heading: 'A new open weights model, and what its benchmarks leave out',
			topic: 'AI models and agents',
			sources: [
				{ title: 'The release post and model card', url: null },
				{ title: 'An independent evaluation', url: null },
			],
		},
		{
			kind: 'news',
			heading: 'A compromised package on a public registry: who is exposed',
			topic: 'Security',
			sources: [
				{ title: 'The registry advisory', url: null },
				{ title: 'The maintainer’s incident report', url: null },
			],
		},
		{
			kind: 'stack',
			heading: 'A Next.js patch release, and who should take it today',
			topic: 'next 16.4.5 to 16.4.6',
			sources: [{ title: 'Release notes, github.com/vercel/next.js', url: null }],
		},
		{
			kind: 'challenge',
			heading: 'The strongest case that coding agents already pay for themselves',
			topic: 'your take: agents are overhyped',
			sources: [{ title: 'Two published engineering write ups', url: null }],
		},
		{
			kind: 'watch',
			heading: 'Due this week: a TypeScript release candidate',
			topic: 'Developer tools',
			sources: [{ title: 'Iteration plan, github.com/microsoft/TypeScript', url: null }],
		},
	],
}

function sampleCard(): Card | null {
	const sample = loadSample()
	if (!sample) return null
	return {
		label: 'Sample episode',
		date: sample.publishedOn,
		minutes: Math.max(1, Math.round(sample.durationSeconds / 60)),
		title: sample.title,
		hasAudio: true,
		notes: sample.segments.map((segment) => ({
			kind: segment.kind,
			heading: segment.heading,
			topic: null,
			sources: segment.sources,
		})),
	}
}

export function Episode() {
	const card = sampleCard() ?? EXAMPLE
	return (
		<article
			aria-label={card.label}
			className="self-start overflow-hidden rounded-card border border-line bg-surface"
		>
			<header className="space-y-3 py-5 pr-5 pl-12 sm:py-7 sm:pr-7 sm:pl-[3.25rem]">
				<p className="flex flex-wrap justify-between gap-x-4 font-mono text-xs text-muted">
					<span>{card.label}</span>
					<span>
						{card.date}, {card.minutes} min
					</span>
				</p>
				<h2 className="text-2xl font-semibold tracking-tight text-balance">{card.title}</h2>
				{card.hasAudio && (
					<audio
						controls
						preload="none"
						src={SAMPLE_AUDIO_PATH}
						aria-label={`Play the sample episode: ${card.title}`}
						className="mt-2 w-full"
					/>
				)}
			</header>
			<ol>
				{card.notes.map((note) => (
					<li key={note.heading} className="flex border-t border-line">
						<span
							aria-hidden="true"
							className="w-8 shrink-0 bg-add-soft py-4 text-center font-mono text-sm leading-6 text-add select-none"
						>
							+
						</span>
						<div className="grid flex-1 gap-x-3 px-4 py-4 sm:grid-cols-[5.5rem_1fr] sm:px-5">
							<span className="font-mono text-xs leading-6 text-muted">{note.kind}</span>
							<div className="space-y-1">
								<p className="leading-6 font-medium text-pretty">{note.heading}</p>
								{note.topic && <p className="font-mono text-xs text-muted">{note.topic}</p>}
								<ul className="text-sm text-muted">
									{note.sources.map((source) => (
										<li key={source.title}>
											{source.url ? (
												<a href={source.url} rel="noreferrer" className="underline-offset-4">
													{source.title}
												</a>
											) : (
												source.title
											)}
										</li>
									))}
								</ul>
							</div>
						</div>
					</li>
				))}
			</ol>
		</article>
	)
}
