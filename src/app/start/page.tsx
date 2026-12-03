import type { Metadata } from 'next'
import { Suspense } from 'react'
import { TrackOnMount } from '@/app/components/browser-events'
import { CONTAINER, ROW, SiteFooter, SiteHeader } from '@/app/components/site-chrome'
import { parseSignupRef } from '@/lib/signup'
import { COMMON_TIME_ZONES } from '@/lib/time'
import { StartForm } from './start-form'

export const metadata: Metadata = {
	title: 'Subscribe',
	description:
		'Subscribe to Diffcast, a daily news podcast made from what you follow. $29 a month.',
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
		<>
			<TrackOnMount event="checkout_canceled" />
			<p role="status" className="card mt-6 border-warn-line bg-warn-soft text-sm">
				Checkout canceled. Nothing was charged.
			</p>
		</>
	)
}

async function SignupRefField({
	searchParams,
}: {
	searchParams: PageProps<'/start'>['searchParams']
}) {
	const signupRef = parseSignupRef((await searchParams)['ref'])
	if (signupRef === null) return null
	return <input type="hidden" name="ref" value={signupRef} />
}

export default function StartPage({ searchParams }: PageProps<'/start'>) {
	return (
		<>
			<SiteHeader variant="start" />
			<main
				id="content"
				tabIndex={-1}
				className={`${CONTAINER} ${ROW} items-start py-14 outline-none sm:py-20`}
			>
				<div className="lg:sticky lg:top-8">
					<h1 className="text-title font-semibold text-balance">Subscribe</h1>
					<p className="mt-4 max-w-[36ch] text-lg leading-8 text-pretty text-muted">
						Payment is on the next page. Your private feed link comes right after with a sample
						episode ready to test.
					</p>
					<p className="mt-4 max-w-[38ch] text-sm leading-6 text-pretty text-muted">
						Your first personalized episode arrives within about an hour of signing up, then by 6:00
						AM on each day you pick. Works in Apple Podcasts, Overcast, Pocket Casts, and any RSS
						app (Spotify does not support private RSS feeds).
					</p>
					<Suspense>
						<CanceledNote searchParams={searchParams} />
					</Suspense>
				</div>
				<div className="rounded-card border border-line bg-surface p-6 sm:p-8">
					<StartForm timeZones={COMMON_TIME_ZONES}>
						<Suspense>
							<SignupRefField searchParams={searchParams} />
						</Suspense>
					</StartForm>
				</div>
			</main>
			<SiteFooter />
		</>
	)
}
