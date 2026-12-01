import Link from 'next/link'
import { AgentSetup } from '@/app/components/agent-setup'
import { ConfirmAction } from '@/app/components/confirm-action'
import { EpisodesBrowser } from '@/app/components/episodes-browser'
import type { EpisodeFeedbackSnapshot } from '@/app/components/episodes-browser'
import { DaysForm, InterestsForm } from '@/app/components/listener-settings'
import { NextEpisode } from '@/app/components/next-episode'
import { ProductFeedbackForm } from '@/app/components/product-feedback-form'
import { SubmitButton } from '@/app/components/submit-button'
import { WorkspaceTabs } from '@/app/components/workspace-tabs'
import type { FeedEpisode } from '@/lib/episode-types'
import { formatInstant } from '@/lib/format'
import { cancelScheduled, isServed, PLAN_LABELS, planOf } from '@/lib/served'
import { stackToLines } from '@/lib/stack-parser'
import type { FeedbackRow } from '@/lib/store/feedback'
import type { StoredInterest } from '@/lib/store/interests'
import type { Listener } from '@/lib/store/listeners'
import type { GrantRow } from '@/lib/store/oauth'
import type { PasskeySummary } from '@/lib/store/passkeys'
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
import { PasskeysSection } from './passkeys-section'

function planLine(listener: Listener): string {
	const plan = planOf(listener)
	if (plan === 'comped') return 'Comped · Episodes on the house'
	if (plan === 'none') return 'No active subscription'
	const label = `$25/mo · ${PLAN_LABELS[plan]}`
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

export function AccountView({
	listener,
	interests,
	grants,
	passkeys = [],
	episodes = [],
	feedback = [],
	latestEpisodeDate,
	origin,
}: {
	listener: Listener
	interests: readonly StoredInterest[]
	grants: readonly GrantRow[]
	passkeys?: readonly PasskeySummary[]
	episodes?: readonly FeedEpisode[]
	feedback?: readonly FeedbackRow[]
	latestEpisodeDate: string | null
	origin: string
}) {
	const served = isServed(listener)
	const audioUrls: Record<number, string | null> = {}
	for (const episode of episodes) {
		audioUrls[episode.id] = served ? `/api/account/audio/${episode.id}` : null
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
			feedbackAction={submitAccountFeedback}
			emptyMessage="No episodes yet. Your first personalized episode arrives by 6:00 AM on your next scheduled day."
		/>
	)

	const interestsPanel = (
		<InterestsForm action={saveAccountInterests} interests={interests} compact />
	)

	const agentsPanel = (
		<div className="space-y-8">
			<section className="space-y-3" aria-labelledby="agents-heading">
				<h2 id="agents-heading" className="text-base font-semibold">
					Connected
				</h2>
				{grants.length === 0 ? (
					<p className="text-sm text-muted">No agents connected yet.</p>
				) : (
					<ul className="divide-y divide-line border-y border-line">
						{grants.map((grant) => (
							<li
								key={grant.id}
								className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3"
							>
								<div className="min-w-0 flex-1">
									<p className="text-sm font-medium">{grant.clientName}</p>
									<p className="font-mono text-xs text-muted tabular-nums">
										Connected {formatInstant(grant.createdAt)} · Last used{' '}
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

			<section className="space-y-3 border-t border-line pt-7" aria-labelledby="connect-heading">
				<div className="space-y-1">
					<h2 id="connect-heading" className="text-base font-semibold">
						Connect an agent
					</h2>
					<p className="text-sm text-pretty text-muted">
						Let your coding agent update interests and days.{' '}
						<Link href="/agents" className="text-fg underline underline-offset-4">
							What it can do
						</Link>
					</p>
				</div>
				<AgentSetup origin={origin} />
			</section>
		</div>
	)

	const settingsPanel = (
		<div className="space-y-9">
			<section className="space-y-3" aria-labelledby="days-heading">
				<h2 id="days-heading" className="text-base font-semibold">
					Delivery days
				</h2>
				<DaysForm action={saveAccountDays} days={listener.days} hideLabel />
			</section>

			<section className="space-y-3 border-t border-line pt-7" aria-labelledby="profile-heading">
				<h2 id="profile-heading" className="text-base font-semibold">
					Profile and stack
				</h2>
				<ProfileForm
					timezone={listener.timezone}
					focus={listener.focus}
					stackLines={stackToLines(listener.stack)}
					timeZones={COMMON_TIME_ZONES}
				/>
			</section>

			<section className="space-y-3 border-t border-line pt-7" aria-labelledby="feed-heading">
				<div className="space-y-1">
					<h2 id="feed-heading" className="text-base font-semibold">
						Private feed link
					</h2>
					<p className="text-sm text-pretty text-muted">
						Issue a fresh podcast URL if yours was lost or shared.
					</p>
				</div>
				<NewFeedLink />
			</section>

			<section className="space-y-4 border-t border-line pt-7" aria-labelledby="security-heading">
				<div className="space-y-1">
					<h2 id="security-heading" className="text-base font-semibold">
						Passkeys and sign in
					</h2>
					<p className="text-sm text-pretty text-muted">
						Sign in with Face ID, Touch ID, or a security key instead of waiting for an email code.
					</p>
				</div>
				<PasskeysSection passkeys={passkeys} />
				<div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
					<form action={signOut}>
						<SubmitButton variant="quiet">Sign out</SubmitButton>
					</form>
					<form action={signOutEverywhere}>
						<SubmitButton variant="destructive">Sign out everywhere</SubmitButton>
					</form>
				</div>
			</section>

			<section className="space-y-3 border-t border-line pt-7" aria-labelledby="plan-heading">
				<h2 id="plan-heading" className="text-base font-semibold">
					Billing
				</h2>
				<p className="text-sm text-muted">{planLine(listener)}</p>
				{cancelScheduled(listener) && (
					<p className="text-sm text-pretty text-muted">
						Episodes keep arriving until then, with no further charges. Use Manage billing to resume
						anytime.
					</p>
				)}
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
						<ProductFeedbackForm action={sendAccountFeedback} />
					</div>
				</details>
			</section>
		</div>
	)

	return (
		<div className="space-y-6">
			<header className="space-y-2">
				<div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
					<h1 className="text-2xl font-semibold tracking-tight text-balance">Your Diffcast</h1>
					<p className="font-mono text-xs text-muted">{listener.email}</p>
				</div>
				<NextEpisode
					listener={listener}
					latestEpisodeDate={latestEpisodeDate}
					label={latestEpisodeDate === null ? 'First episode' : 'Next episode'}
					compact
				/>
			</header>

			<WorkspaceTabs
				label="Account sections"
				defaultTab="episodes"
				episodeTabId="episodes"
				tabs={[
					{ id: 'episodes', label: 'Episodes', content: episodesPanel },
					{ id: 'interests', label: 'Interests', content: interestsPanel },
					{ id: 'agents', label: 'Agents', content: agentsPanel },
					{ id: 'settings', label: 'Settings', content: settingsPanel },
				]}
			/>
		</div>
	)
}
