import type { Metadata } from 'next'
import { Suspense } from 'react'
import { CONTAINER, ROW, SiteFooter, SiteHeader } from '@/app/components/site-chrome'
import { COMMON_TIME_ZONES } from '@/lib/time'
import { StartForm } from './start-form'

export const metadata: Metadata = {
	title: 'Subscribe',
	description:
		'Subscribe to Diffcast, a daily news podcast made from what you follow. $25 a month.',
	alternates: { canonical: '/start' },
}

async function CanceledNote({
	searchParams,
}: {
	searchParams: PageProps<'/start'>['searchParams']
}) {
	const { canceled } = await searchParams
	if (canceled !== '1') return null
	return (
		<p role="status" className="card mt-6 border-warn-line bg-warn-soft text-sm">
			Checkout canceled. Nothing was charged.
		</p>
	)
}

export default function StartPage({ searchParams }: PageProps<'/start'>) {
	return (
		<>
			<SiteHeader />
			<main className={`${CONTAINER} ${ROW} items-start py-14 sm:py-20`}>
				<div className="lg:sticky lg:top-8">
					<h1 className="text-title font-semibold text-balance">Subscribe</h1>
					<p className="mt-4 max-w-[36ch] text-lg leading-8 text-pretty text-muted">
						Payment is on the next page. Your feed link comes right after.
					</p>
					<Suspense>
						<CanceledNote searchParams={searchParams} />
					</Suspense>
				</div>
				<div className="rounded-card border border-line bg-surface p-6 sm:p-8">
					<StartForm timeZones={COMMON_TIME_ZONES} />
				</div>
			</main>
			<SiteFooter />
		</>
	)
}
