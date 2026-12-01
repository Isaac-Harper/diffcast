import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import { SiteFooter, SiteHeader } from '@/app/components/site-chrome'
import { Toaster } from '@/app/components/toaster'
import { requestOrigin } from '@/lib/http'
import { requireListener } from '@/lib/listener-auth'
import { listFeedEpisodes } from '@/lib/store/episodes'
import { latestFeedbackForListener } from '@/lib/store/feedback'
import { listInterests } from '@/lib/store/interests'
import { listGrants } from '@/lib/store/oauth'
import { listPasskeys } from '@/lib/store/passkeys'
import { getListener } from '@/lib/store/listeners'
import { AccountView } from './account-view'

export const metadata: Metadata = {
	title: 'Your account',
	robots: { index: false, follow: false },
}

async function Account() {
	const listenerId = await requireListener()
	const [listener, interests, grants, passkeys, episodes, feedback, headerList] = await Promise.all(
		[
			getListener(listenerId),
			listInterests(listenerId),
			listGrants(listenerId),
			listPasskeys(listenerId),
			listFeedEpisodes(listenerId, 10),
			latestFeedbackForListener(listenerId),
			headers(),
		]
	)
	if (!listener) redirect('/signin')
	return (
		<AccountView
			listener={listener}
			interests={interests}
			grants={grants}
			passkeys={passkeys}
			episodes={episodes}
			feedback={feedback}
			latestEpisodeDate={episodes[0]?.published_on ?? null}
			origin={requestOrigin(headerList)}
		/>
	)
}

export default function AccountPage() {
	return (
		<>
			<SiteHeader variant="account" />
			<main
				id="content"
				tabIndex={-1}
				className="mx-auto w-full max-w-2xl px-5 py-8 outline-none sm:px-8 sm:py-10"
			>
				<Suspense fallback={<p className="text-muted">Loading…</p>}>
					<Account />
				</Suspense>
			</main>
			<SiteFooter />
			<Toaster />
		</>
	)
}
