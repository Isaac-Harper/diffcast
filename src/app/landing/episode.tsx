import { loadSample, SAMPLE_AUDIO_PATH } from '@/lib/sample'
import { EpisodeCard } from './episode-card'
import type { EpisodeCardData } from './episode-card'

const EXAMPLE: EpisodeCardData = {
	label: 'Example notes',
	date: 'Mon, Nov 16',
	minutes: 10,
	title: 'A new open model and a vote on bike lanes',
	audioSrc: null,
	audioSeconds: null,
	waveform: null,
	notes: [
		{
			kind: 'news',
			heading: 'A new open weights model and what its benchmarks miss',
			topic: 'AI models and agents',
			startSeconds: null,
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
			startSeconds: null,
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
			startSeconds: null,
			change: { name: 'next', from: '16.4.5', to: '16.4.6' },
			sources: [{ title: 'Release notes, github.com/vercel/next.js', url: null }],
		},
		{
			kind: 'challenge',
			heading: 'The strongest case that coding agents pay for themselves',
			topic: 'your take: agents are overhyped',
			startSeconds: null,
			change: null,
			sources: [{ title: 'Two published engineering write ups', url: null }],
		},
		{
			kind: 'watch',
			heading: 'Due this week: the Fed rate decision',
			topic: 'Markets',
			startSeconds: null,
			change: null,
			sources: [{ title: 'FOMC meeting calendar, federalreserve.gov', url: null }],
		},
	],
}

function sampleCard(): EpisodeCardData | null {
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
		audioSrc: SAMPLE_AUDIO_PATH,
		audioSeconds: sample.durationSeconds,
		waveform: sample.waveform ?? null,
		notes: sample.segments.map((segment) => ({
			kind: segment.kind,
			heading: segment.heading,
			topic: segment.challenges ? `your take: ${segment.challenges}` : (segment.topic ?? null),
			startSeconds: segment.startSeconds ?? null,
			change: null,
			sources: segment.sources,
		})),
	}
}

export function Episode() {
	return <EpisodeCard card={sampleCard() ?? EXAMPLE} />
}
