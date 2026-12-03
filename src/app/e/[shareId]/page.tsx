import type { Metadata } from 'next'
import { Suspense } from 'react'
import { CONTAINER, SiteFooter, SiteHeader } from '@/app/components/site-chrome'
import { shareStartPath } from '@/lib/episode-share'
import { GetYourOwn, SharedEpisodeView, ShareCta } from './shared-episode'

export const metadata: Metadata = {
	title: 'Shared episode',
	robots: { index: false, follow: false },
	referrer: 'no-referrer',
}

export default function SharedEpisodePage({ params, searchParams }: PageProps<'/e/[shareId]'>) {
	return (
		<>
			<SiteHeader
				actions={
					<Suspense fallback={<GetYourOwn href={shareStartPath(null)} />}>
						<ShareCta searchParams={searchParams} />
					</Suspense>
				}
			/>
			<main
				id="content"
				tabIndex={-1}
				className={`${CONTAINER} pt-10 pb-16 outline-none sm:pt-14 sm:pb-24`}
			>
				<Suspense fallback={<p className="text-muted">Loading…</p>}>
					<SharedEpisodeView params={params} />
				</Suspense>
			</main>
			<SiteFooter />
		</>
	)
}
