import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { CopyButton } from '@/app/components/copy-button'
import { EpisodesBrowser } from '@/app/components/episodes-browser'
import type { EpisodeFeedbackSnapshot } from '@/app/components/episodes-browser'
import { DaysForm, InterestsForm } from '@/app/components/listener-settings'
import { NextEpisode } from '@/app/components/next-episode'
import { ProductFeedbackForm } from '@/app/components/product-feedback-form'
import { SiteFooter, SiteHeader } from '@/app/components/site-chrome'
import { WorkspaceTabs } from '@/app/components/workspace-tabs'
import { feedAccess } from '@/lib/feed-access'
import { episodeAudioUrl, feedUrl } from '@/lib/feed-tokens'
import { FEED_EPISODES } from '@/lib/feed'
import { requestOrigin } from '@/lib/http'
import { listFeedEpisodes } from '@/lib/store/episodes'
import { latestFeedbackForListener } from '@/lib/store/feedback'
import { listInterests } from '@/lib/store/interests'
import { getListener } from '@/lib/store/listeners'
import { forwardedIp } from '@/lib/throttle'
import { saveMyDays, saveMyInterests, sendMyFeedback, submitFeedback } from './actions'
import { SignInLinkForm } from './forms'

export const metadata: Metadata = {
	title: 'Your episodes',
	robots: { index: false, follow: false },
	referrer: 'no-referrer',
}

async function ListenerView({ params }: { params: Promise<{ token: string }> }) {
	const { token } = await params
	const headerList = await headers()
	const access = await feedAccess(forwardedIp(headerList.get('x-forwarded-for')), token)
	if (typeof access === 'number') notFound()

	const [listener, episodes, feedback, interests] = await Promise.all([
		getListener(access.listenerId),
		listFeedEpisodes(access.listenerId, FEED_EPISODES),
		latestFeedbackForListener(access.listenerId),
		listInterests(access.listenerId),
	])
	if (!listener) notFound()

	const feed = feedUrl(requestOrigin(headerList), token)
	const audioUrls: Record<number, string | null> = {}
	for (const episode of episodes) {
		audioUrls[episode.id] = episodeAudioUrl('', token, episode.id)
	}
	const feedbackByEpisode: Record<number, EpisodeFeedbackSnapshot> = {}
	for (const row of feedback) {
		feedbackByEpisode[row.episode_id] = {
			listened: row.listened,
			useful: row.useful,
			note: row.note,
		}
	}

	const episodesPanel = (
		<EpisodesBrowser
			episodes={episodes}
			audioUrls={audioUrls}
			feedbackByEpisode={feedbackByEpisode}
			feedbackAction={submitFeedback}
			feedbackHidden={{ token }}
			emptyMessage="No episodes yet. Add your private feed in Settings to a podcast app and the first episode downloads on its own."
		/>
	)

	const interestsPanel = (
		<InterestsForm action={saveMyInterests} hidden={{ token }} interests={interests} compact />
	)

	const settingsPanel = (
		<div className="space-y-9">
			<section className="space-y-3" aria-labelledby="days-heading">
				<h2 id="days-heading" className="text-base font-semibold">
					Delivery days
				</h2>
				<DaysForm action={saveMyDays} hidden={{ token }} days={listener.days} hideLabel />
			</section>

			<section
				className="space-y-3 border-t border-line pt-7 text-sm"
				aria-labelledby="feed-heading"
			>
				<h2 id="feed-heading" className="text-base font-semibold">
					Podcast app feed
				</h2>
				<div className="flex items-center gap-2">
					<code className="code-chip">{feed}</code>
					<CopyButton value={feed} label="feed URL" />
				</div>
				<p className="text-pretty text-muted">
					Apple Podcasts: Library, •••, Follow a Show by URL. Overcast: +, Add URL. Keep this link
					private.
				</p>
			</section>

			<section
				className="space-y-2 border-t border-line pt-7"
				aria-labelledby="account-link-heading"
			>
				<h2 id="account-link-heading" className="text-base font-semibold">
					Full account
				</h2>
				<SignInLinkForm token={token} />
			</section>

			<section className="border-t border-line pt-7" aria-labelledby="send-feedback-heading">
				<details className="group">
					<summary
						id="send-feedback-heading"
						className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium select-none [&::-webkit-details-marker]:hidden"
					>
						<span>Send feedback to Diffcast</span>
						<span className="font-mono text-xs font-normal text-muted group-open:hidden">Open</span>
						<span className="hidden font-mono text-xs font-normal text-muted group-open:inline">
							Close
						</span>
					</summary>
					<div className="pt-4">
						<ProductFeedbackForm action={sendMyFeedback} hidden={{ token }} />
					</div>
				</details>
			</section>
		</div>
	)

	return (
		<div className="space-y-6">
			<header className="space-y-2">
				<h1 className="text-2xl font-semibold tracking-tight text-balance">Your Diffcast</h1>
				<NextEpisode
					listener={listener}
					latestEpisodeDate={episodes[0]?.published_on ?? null}
					label={episodes.length === 0 ? 'First episode' : 'Next episode'}
					compact
				/>
			</header>

			<WorkspaceTabs
				label="Listener sections"
				defaultTab="episodes"
				episodeTabId="episodes"
				tabs={[
					{ id: 'episodes', label: 'Episodes', content: episodesPanel },
					{ id: 'interests', label: 'Interests', content: interestsPanel },
					{ id: 'settings', label: 'Settings', content: settingsPanel },
				]}
			/>
		</div>
	)
}

export default function ListenerPage({ params }: PageProps<'/l/[token]'>) {
	return (
		<>
			<SiteHeader variant="account" />
			<main
				id="content"
				tabIndex={-1}
				className="mx-auto w-full max-w-2xl px-5 py-8 outline-none sm:px-8 sm:py-10"
			>
				<Suspense fallback={<p className="text-muted">Loading…</p>}>
					<ListenerView params={params} />
				</Suspense>
			</main>
			<SiteFooter />
		</>
	)
}
