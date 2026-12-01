import Link from 'next/link'
import { AgentSetup } from '@/app/components/agent-setup'
import { AudioPlayer } from '@/app/components/audio-player'
import { DaysForm, InterestsForm } from '@/app/components/listener-settings'
import { ConfirmAction } from '@/app/components/confirm-action'
import { FeedbackForm } from '@/app/components/episode-feedback-form'
import { NextEpisode } from '@/app/components/next-episode'
import { ProductFeedbackForm } from '@/app/components/product-feedback-form'
import { SegmentList } from '@/app/components/segment-list'
import { SubmitButton } from '@/app/components/submit-button'
import type { FeedEpisode } from '@/lib/episode-types'
import { formatDate, formatInstant, formatMinutes } from '@/lib/format'
import { cancelScheduled, isServed, PLAN_LABELS, planOf } from '@/lib/served'
import { stackToLines } from '@/lib/stack-parser'
import type { FeedbackRow } from '@/lib/store/feedback'
import type { StoredInterest } from '@/lib/store/interests'
import type { Listener } from '@/lib/store/listeners'
import type { GrantRow } from '@/lib/store/oauth'
import { COMMON_TIME_ZONES } from '@/lib/time'
import { signOut } from '../signin/actions'
import {
	cancelSubscription,
	disconnectAgent,
	openBillingPortal,
	saveAccountDays,
	saveAccountInterests,
	sendAccountFeedback,
	signOutEverywhere,
	submitAccountFeedback,
} from './actions'
import { NewFeedLink, ProfileForm } from './forms'

function planLine(listener: Listener): string {
	const plan = planOf(listener)
	if (plan === 'comped') return 'Comped: episodes are on the house.'
	if (plan === 'none') return 'No subscription.'
	const label = `$25 a month · ${PLAN_LABELS[plan]}`
	if (cancelScheduled(listener)) return `${label} · Cancels ${formatInstant(listener.cancel_at)}`
	const end = plan === 'canceled' ? listener.service_ended_at : listener.current_period_end
	if (!end) return label
	return `${label} · ${plan === 'canceled' ? 'Ended' : 'Renews'} ${formatInstant(end)}`
}

function canCancel(listener: Listener): boolean {
	return (
		listener.stripe_subscription_id !== null &&
		!listener.comped &&
		isServed(listener) &&
		listener.cancel_at === null
	)
}

function EpisodeFeedback({
	episode,
	current,
}: {
	episode: FeedEpisode
	current: FeedbackRow | null
}) {
	return (
		<FeedbackForm
			action={submitAccountFeedback}
			episodeId={episode.id}
			episodeDate={formatDate(episode.published_on)}
			current={
				current ? { listened: current.listened, useful: current.useful, note: current.note } : null
			}
		/>
	)
}

export function AccountView({
	listener,
	interests,
	grants,
	episodes = [],
	feedback = [],
	latestEpisodeDate,
	origin,
}: {
	listener: Listener
	interests: readonly StoredInterest[]
	grants: readonly GrantRow[]
	episodes?: readonly FeedEpisode[]
	feedback?: readonly FeedbackRow[]
	latestEpisodeDate: string | null
	origin: string
}) {
	const feedbackByEpisode = new Map(feedback.map((row) => [row.episode_id, row]))
	return (
		<div className="space-y-6">
			<header className="space-y-1">
				<h1 className="text-title font-semibold text-balance">Your account</h1>
				<p className="text-muted">{listener.email}</p>
			</header>

			<section className="card space-y-3" aria-labelledby="plan-heading">
				<h2 id="plan-heading" className="text-lg font-semibold">
					Plan
				</h2>
				<p className="text-sm">{planLine(listener)}</p>
				{cancelScheduled(listener) && (
					<p className="text-sm text-pretty text-muted">
						Episodes keep arriving until then, with no further charges. To keep the subscription,
						use Manage billing.
					</p>
				)}
				<NextEpisode
					listener={listener}
					latestEpisodeDate={latestEpisodeDate}
					label={latestEpisodeDate === null ? 'Your first episode' : 'Your next episode'}
				/>
				<div className="flex flex-wrap gap-3">
					{listener.stripe_customer_id && (
						<form action={openBillingPortal}>
							<SubmitButton>Manage billing</SubmitButton>
						</form>
					)}
					{canCancel(listener) && listener.current_period_end && (
						<ConfirmAction
							action={cancelSubscription}
							fields={{}}
							trigger="Cancel subscription"
							title="Cancel your subscription?"
							description={`Episodes keep arriving until ${formatInstant(listener.current_period_end)}, then the feed stops. No further charges.`}
							confirmLabel="Cancel subscription"
							doneMessage="Subscription canceled. Episodes arrive until the period ends."
							dismissLabel="Keep subscription"
							destructive
						/>
					)}
				</div>
			</section>

			<section id="episodes" className="space-y-4" aria-labelledby="episodes-heading">
				<h2 id="episodes-heading" className="text-lg font-semibold">
					Your episodes
				</h2>
				{episodes.length === 0 ? (
					<p className="card text-sm text-pretty text-muted">
						No episodes yet. Your first personalized episode arrives by 6:00 AM on your next
						scheduled day.
					</p>
				) : (
					<div className="space-y-4">
						{episodes.map((episode) => (
							<article key={episode.id} className="card space-y-4">
								<header className="space-y-1">
									<p className="font-mono text-xs text-muted tabular-nums">
										{formatDate(episode.published_on)} · {formatMinutes(episode.duration_seconds)}
									</p>
									<h3 className="text-lg font-semibold text-balance">{episode.title}</h3>
								</header>
								{isServed(listener) && (
									<AudioPlayer
										src={`/api/account/audio/${episode.id}`}
										durationSeconds={episode.duration_seconds}
										label={`Player for ${episode.title}`}
									/>
								)}
								<p className="text-pretty">{episode.summary}</p>
								<SegmentList segments={episode.segments} />
								<EpisodeFeedback
									episode={episode}
									current={feedbackByEpisode.get(episode.id) ?? null}
								/>
							</article>
						))}
					</div>
				)}
			</section>

			<section className="card space-y-3" aria-labelledby="interests-heading">
				<h2 id="interests-heading" className="text-lg font-semibold">
					Interests
				</h2>
				<InterestsForm action={saveAccountInterests} interests={interests} />
			</section>

			<section className="card space-y-3" aria-labelledby="days-heading">
				<h2 id="days-heading" className="text-lg font-semibold">
					Days
				</h2>
				<DaysForm action={saveAccountDays} days={listener.days} />
			</section>

			<section className="card space-y-3" aria-labelledby="profile-heading">
				<h2 id="profile-heading" className="text-lg font-semibold">
					Delivery and stack
				</h2>
				{listener.stack.length === 0 && (
					<p className="text-sm text-pretty text-muted">
						No stack yet. Paste a package.json or one package per line, and episodes add a segment
						on days one of your packages ships a release.
					</p>
				)}
				<ProfileForm
					timezone={listener.timezone}
					focus={listener.focus}
					stackLines={stackToLines(listener.stack)}
					timeZones={COMMON_TIME_ZONES}
				/>
			</section>

			<section className="card space-y-3" aria-labelledby="agents-heading">
				<h2 id="agents-heading" className="text-lg font-semibold">
					Connected agents
				</h2>
				{grants.length === 0 ? (
					<p className="text-sm text-muted">No agent is connected.</p>
				) : (
					<ul className="divide-y divide-line">
						{grants.map((grant) => (
							<li
								key={grant.id}
								className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0"
							>
								<div className="min-w-0 flex-1">
									<p className="font-medium">{grant.clientName}</p>
									<p className="text-sm text-muted">
										Connected {formatInstant(grant.createdAt)} · last used{' '}
										{formatInstant(grant.lastUsedAt)}
									</p>
								</div>
								<form action={disconnectAgent}>
									<input type="hidden" name="grantId" value={grant.id} />
									<SubmitButton variant="destructive">
										Disconnect<span className="sr-only"> {grant.clientName}</span>
									</SubmitButton>
								</form>
							</li>
						))}
					</ul>
				)}
			</section>

			<section className="card space-y-3" aria-labelledby="connect-heading">
				<h2 id="connect-heading" className="text-lg font-semibold">
					Connect your agent
				</h2>
				<p className="text-sm text-pretty text-muted">
					A coding agent can update your interests and days. Add this server and sign in once.{' '}
					<Link href="/agents" className="text-fg">
						What it can do
					</Link>
				</p>
				<AgentSetup origin={origin} />
			</section>

			<section className="card space-y-3" aria-labelledby="feed-heading">
				<h2 id="feed-heading" className="text-lg font-semibold">
					Feed link
				</h2>
				<p className="text-sm text-pretty text-muted">
					Get a new link if yours is lost or shared. Revoking old links stops them in every app and
					signs out other browsers.
				</p>
				<NewFeedLink />
			</section>

			<section className="card space-y-3" aria-labelledby="send-feedback-heading">
				<h2 id="send-feedback-heading" className="text-lg font-semibold">
					Send feedback
				</h2>
				<p className="text-sm text-pretty text-muted">
					A bug, an idea or anything else about Diffcast. Every message is read.
				</p>
				<ProductFeedbackForm action={sendAccountFeedback} />
			</section>

			<section className="card space-y-3" aria-labelledby="sessions-heading">
				<h2 id="sessions-heading" className="text-lg font-semibold">
					Sign in
				</h2>
				<p className="text-sm text-pretty text-muted">
					Sign out everywhere ends every browser session, including this one. Connected agents stay
					connected.
				</p>
				<div className="flex flex-wrap gap-3">
					<form action={signOutEverywhere}>
						<SubmitButton variant="destructive">Sign out everywhere</SubmitButton>
					</form>
					<form action={signOut}>
						<SubmitButton variant="quiet">Sign out</SubmitButton>
					</form>
				</div>
			</section>
		</div>
	)
}
