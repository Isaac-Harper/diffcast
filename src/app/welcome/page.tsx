import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { NextEpisode, InterestChips } from '@/app/components/next-episode'
import { SiteFooter, SiteHeader } from '@/app/components/site-chrome'
import { SubmitButton } from '@/app/components/submit-button'
import { welcomeState } from '@/lib/billing/welcome'
import { latestEpisodeDate } from '@/lib/store/episodes'
import { activeInterests } from '@/lib/store/interests'
import { getListener } from '@/lib/store/listeners'
import { openAccountFromWelcome } from './actions'
import { PendingRefresh } from './pending-refresh'
import { WelcomeLinks } from './welcome-links'

export const metadata: Metadata = {
	title: 'Welcome',
	robots: { index: false, follow: false },
	referrer: 'no-referrer',
}

async function WelcomeView({
	searchParams,
}: {
	searchParams: PageProps<'/welcome'>['searchParams']
}) {
	const raw = (await searchParams)['session_id']
	const sessionId = typeof raw === 'string' ? raw : ''
	const state = await welcomeState(sessionId)

	if (state.kind === 'invalid') {
		return (
			<p className="mt-6 text-lg text-muted">
				This page needs the link Stripe sent you back with. If you subscribed, check your email or{' '}
				<Link href="/signin" className="font-medium text-fg">
					sign in
				</Link>
				.
			</p>
		)
	}
	if (state.kind === 'pending') {
		return <PendingRefresh />
	}
	return (
		<div className="mt-8 space-y-6">
			<p className="text-lg leading-8 text-pretty text-muted">Your subscription is active.</p>
			<FirstEpisode listenerId={state.listenerId} />
			{state.kind === 'shown' ? (
				<div className="card space-y-4">
					<p className="text-pretty">
						Your feed link was already shown on this page and sent to your email. You can manage
						interests, episodes, or generate a new link in your account.
					</p>
					<form action={openAccountFromWelcome}>
						<input type="hidden" name="sessionId" value={sessionId} />
						<SubmitButton variant="solid">Open your account</SubmitButton>
					</form>
				</div>
			) : (
				<section className="space-y-3" aria-labelledby="feed-heading">
					<h2 id="feed-heading" className="text-lg font-semibold">
						Add your private feed to a podcast app
					</h2>
					<WelcomeLinks sessionId={sessionId} />
				</section>
			)}
		</div>
	)
}

async function FirstEpisode({ listenerId }: { listenerId: number }) {
	const [listener, interests, latest] = await Promise.all([
		getListener(listenerId),
		activeInterests([listenerId]),
		latestEpisodeDate(listenerId),
	])
	if (!listener) throw new Error(`Welcome listener ${listenerId} is missing`)
	const covered = interests.get(listenerId) ?? []
	return (
		<section className="card space-y-4" aria-label="First episode">
			<NextEpisode
				listener={listener}
				latestEpisodeDate={latest}
				label={latest === null ? 'Your first episode' : 'Your next episode'}
			/>
			<div className="space-y-2 text-sm">
				<InterestChips interests={covered.map((interest) => interest.topic)} />
				<p className="text-pretty text-muted">
					{listener.stack.length === 0
						? 'No stack yet. Add one from your account to hear about releases in your packages.'
						: `Plus a segment on days one of your ${listener.stack.length} packages ships a release.`}{' '}
					Change interests or days on your episodes page (the link below) any time before the
					episode is made.
				</p>
			</div>
		</section>
	)
}

export default function WelcomePage({ searchParams }: PageProps<'/welcome'>) {
	return (
		<>
			<SiteHeader variant="account" />
			<main
				id="content"
				tabIndex={-1}
				className="mx-auto w-full max-w-2xl px-5 py-14 outline-none sm:px-8 sm:py-20"
			>
				<h1 className="text-title font-semibold text-balance">Welcome to Diffcast</h1>
				<Suspense fallback={<p className="mt-6 text-muted">Loading…</p>}>
					<WelcomeView searchParams={searchParams} />
				</Suspense>
			</main>
			<SiteFooter />
		</>
	)
}
