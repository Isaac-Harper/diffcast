import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { AudioPlayer } from '@/app/components/audio-player'
import { CopyButton } from '@/app/components/copy-button'
import { FeedbackForm } from '@/app/components/episode-feedback-form'
import { DaysForm, InterestsForm } from '@/app/components/listener-settings'
import { NextEpisode } from '@/app/components/next-episode'
import { ProductFeedbackForm } from '@/app/components/product-feedback-form'
import { SegmentList } from '@/app/components/segment-list'
import { SiteFooter, SiteHeader } from '@/app/components/site-chrome'
import { feedAccess } from '@/lib/feed-access'
import { episodeAudioUrl, feedUrl } from '@/lib/feed-tokens'
import { FEED_EPISODES } from '@/lib/feed'
import { formatDate, formatMinutes } from '@/lib/format'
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
	const feedbackByEpisode = new Map(feedback.map((row) => [row.episode_id, row]))

	return (
		<>
			<header className="space-y-1">
				<h1 className="text-title font-semibold text-balance">Your episodes</h1>
				<SignInLinkForm token={token} />
			</header>

			<section className="card" aria-label="Next episode">
				<NextEpisode
					listener={listener}
					latestEpisodeDate={episodes[0]?.published_on ?? null}
					label={episodes.length === 0 ? 'Your first episode' : 'Your next episode'}
				/>
			</section>

			<section className="card space-y-3" aria-labelledby="interests-heading">
				<h2 id="interests-heading" className="text-lg font-semibold">
					Interests
				</h2>
				<InterestsForm action={saveMyInterests} hidden={{ token }} interests={interests} />
			</section>

			<section className="card space-y-3" aria-labelledby="days-heading">
				<h2 id="days-heading" className="text-lg font-semibold">
					Days
				</h2>
				<DaysForm action={saveMyDays} hidden={{ token }} days={listener.days} />
			</section>

			<section className="card space-y-2 text-sm" aria-labelledby="feed-heading">
				<h2 id="feed-heading" className="text-lg font-semibold">
					Listen in your podcast app
				</h2>
				<div className="flex items-center gap-2">
					<code className="code-chip">{feed}</code>
					<CopyButton value={feed} label="feed URL" />
				</div>
				<p className="text-pretty text-muted">
					Apple Podcasts: Library, the ••• menu, Follow a Show by URL, then paste. Overcast: the +
					button, Add URL, then paste. Keep this link private.
				</p>
			</section>

			<section className="space-y-6" aria-label="Episodes">
				{episodes.length === 0 && (
					<p className="card text-pretty text-muted">
						No episodes yet. Add the feed above to a podcast app and the first one downloads on its
						own. Changes to interests and days count until the episode is made.
					</p>
				)}
				{episodes.map((episode) => {
					const current = feedbackByEpisode.get(episode.id)
					return (
						<article key={episode.id} className="card space-y-4">
							<header className="space-y-1">
								<p className="font-mono text-xs text-muted tabular-nums">
									{formatDate(episode.published_on)} · {formatMinutes(episode.duration_seconds)}
								</p>
								<h2 className="text-lg font-semibold text-balance">{episode.title}</h2>
							</header>
							<AudioPlayer
								src={episodeAudioUrl('', token, episode.id)}
								durationSeconds={episode.duration_seconds}
								label={`Player for ${episode.title}`}
							/>
							<p className="text-pretty">{episode.summary}</p>
							<SegmentList segments={episode.segments} />
							<FeedbackForm
								action={submitFeedback}
								hidden={{ token }}
								episodeId={episode.id}
								episodeDate={formatDate(episode.published_on)}
								current={
									current
										? { listened: current.listened, useful: current.useful, note: current.note }
										: null
								}
							/>
						</article>
					)
				})}
			</section>

			<section className="card space-y-3" aria-labelledby="send-feedback-heading">
				<h2 id="send-feedback-heading" className="text-lg font-semibold">
					Send feedback
				</h2>
				<p className="text-sm text-pretty text-muted">
					A bug, an idea or anything else about Diffcast. Every message is read.
				</p>
				<ProductFeedbackForm action={sendMyFeedback} hidden={{ token }} />
			</section>
		</>
	)
}

export default function ListenerPage({ params }: PageProps<'/l/[token]'>) {
	return (
		<>
			<SiteHeader variant="account" />
			<main
				id="content"
				tabIndex={-1}
				className="mx-auto w-full max-w-2xl space-y-6 px-5 py-10 outline-none sm:px-8"
			>
				<Suspense fallback={<p className="text-muted">Loading…</p>}>
					<ListenerView params={params} />
				</Suspense>
			</main>
			<SiteFooter />
		</>
	)
}
