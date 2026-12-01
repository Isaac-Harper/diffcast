import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { CONTAINER, ROW, SiteFooter, SiteHeader } from '@/app/components/site-chrome'
import { safeReturnPath } from '@/lib/return-path'
import { SignInForm } from './signin-form'

export const metadata: Metadata = {
	title: 'Sign in',
	robots: { index: false, follow: false },
}

async function Notice({
	query,
	next,
}: {
	query: Record<string, string | string[] | undefined>
	next: string | null
}) {
	if (next?.startsWith('/oauth/authorize')) {
		return (
			<p role="status" className="card mb-6 text-sm text-pretty">
				Sign in to connect your agent. Open the emailed link in this browser.
			</p>
		)
	}
	if (query['error'] === 'expired') {
		return (
			<p role="alert" className="card mb-6 border-warn-line bg-warn-soft text-sm">
				That sign in link has expired or was already used. Ask for a new one below.
			</p>
		)
	}
	if (query['error'] === 'throttled') {
		return (
			<p role="alert" className="card mb-6 border-warn-line bg-warn-soft text-sm">
				Too many attempts from this network. Wait ten minutes and try again.
			</p>
		)
	}
	if (query['signed_out'] === 'everywhere') {
		return (
			<p role="status" className="mb-6 text-sm text-muted">
				Signed out everywhere. Every browser needs a new sign in link.
			</p>
		)
	}
	if (query['signed_out'] === '1') {
		return (
			<p role="status" className="mb-6 text-sm text-muted">
				Signed out.
			</p>
		)
	}
	return null
}

async function SignInArea({
	searchParams,
}: {
	searchParams: PageProps<'/signin'>['searchParams']
}) {
	const query = await searchParams
	const next = safeReturnPath(query['next'])
	return (
		<>
			<Notice query={query} next={next} />
			<div className="rounded-card border border-line bg-surface p-6">
				<SignInForm next={next} />
			</div>
		</>
	)
}

function CardPlaceholder() {
	return (
		<div aria-hidden="true" className="h-[10.25rem] rounded-card border border-line bg-surface" />
	)
}

export default function SignInPage({ searchParams }: PageProps<'/signin'>) {
	return (
		<>
			<SiteHeader variant="signin" />
			<main
				id="content"
				tabIndex={-1}
				className={`${CONTAINER} ${ROW} items-start py-14 outline-none sm:py-20`}
			>
				<div>
					<h1 className="text-title font-semibold text-balance">Sign in</h1>
					<p className="mt-4 max-w-[36ch] text-lg leading-8 text-pretty text-muted">
						Enter your subscription email for a one time link.
					</p>
				</div>
				<div>
					<Suspense fallback={<CardPlaceholder />}>
						<SignInArea searchParams={searchParams} />
					</Suspense>
					<p className="mt-6 text-sm text-muted">
						Not subscribed yet?{' '}
						<Link href="/start" className="font-medium text-fg">
							Start for $25 a month
						</Link>
					</p>
				</div>
			</main>
			<SiteFooter />
		</>
	)
}
