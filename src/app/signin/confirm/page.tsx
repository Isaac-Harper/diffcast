import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { SiteFooter, SiteHeader } from '@/app/components/site-chrome'
import { SubmitButton } from '@/app/components/submit-button'
import { isLoginToken } from '@/lib/listener-session'
import { safeReturnPath } from '@/lib/return-path'
import { confirmSignIn } from '../actions'

export const metadata: Metadata = {
	title: 'Sign in',
	robots: { index: false, follow: false },
	referrer: 'no-referrer',
}

async function ConfirmForm({
	searchParams,
}: {
	searchParams: PageProps<'/signin/confirm'>['searchParams']
}) {
	const query = await searchParams
	const raw = query['token']
	const next = safeReturnPath(query['next'])
	if (typeof raw !== 'string' || !isLoginToken(raw)) {
		const retryHref = next ? `/signin?next=${encodeURIComponent(next)}` : '/signin'
		return (
			<div className="card mt-8 space-y-4">
				<p role="alert" className="text-sm text-pretty">
					That sign in link is invalid or incomplete.
				</p>
				<Link
					href={retryHref}
					data-slot="button"
					data-variant="solid"
					className="inline-flex items-center px-4 text-sm font-medium"
				>
					Get a new sign in code
				</Link>
			</div>
		)
	}
	return (
		<form action={confirmSignIn} className="mt-8">
			<input type="hidden" name="token" value={raw} />
			{next && <input type="hidden" name="next" value={next} />}
			<SubmitButton variant="solid" size="lg">
				Sign in to Diffcast
			</SubmitButton>
		</form>
	)
}

export default function ConfirmSignInPage({ searchParams }: PageProps<'/signin/confirm'>) {
	return (
		<>
			<SiteHeader variant="signin" />
			<main
				id="content"
				tabIndex={-1}
				className="mx-auto w-full max-w-md px-5 py-14 outline-none sm:px-8 sm:py-20"
			>
				<h1 className="text-title font-semibold text-balance">Sign in</h1>
				<p className="mt-3 text-pretty text-muted">One click to finish. The link works once.</p>
				<Suspense>
					<ConfirmForm searchParams={searchParams} />
				</Suspense>
			</main>
			<SiteFooter />
		</>
	)
}
