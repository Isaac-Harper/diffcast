import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import { CONTAINER, ROW, SiteFooter, SiteHeader } from '@/app/components/site-chrome'
import { sessionListenerId } from '@/lib/listener-auth'
import { safeReturnPath } from '@/lib/return-path'
import { SignInForm } from './signin-form'

export const metadata: Metadata = {
	title: 'Sign in',
	robots: { index: false, follow: false },
}

function Notices({
	query,
	next,
}: {
	query: Record<string, string | string[] | undefined>
	next: string | null
}) {
	const notices: { key: string; role: 'status' | 'alert'; className: string; text: string }[] = []
	if (next?.startsWith('/oauth/authorize')) {
		notices.push({
			key: 'oauth',
			role: 'status',
			className: 'card text-sm text-pretty',
			text: 'Sign in to connect your agent. Enter the 6-digit code from your email to stay in this browser.',
		})
	}
	if (query['error'] === 'expired') {
		notices.push({
			key: 'expired',
			role: 'alert',
			className: 'card border-warn-line bg-warn-soft text-sm',
			text: 'That sign in link has expired or was already used. Ask for a new code below.',
		})
	}
	if (query['error'] === 'throttled') {
		notices.push({
			key: 'throttled',
			role: 'alert',
			className: 'card border-warn-line bg-warn-soft text-sm',
			text: 'Too many attempts from this network. Wait ten minutes and try again.',
		})
	}
	if (query['signed_out'] === 'everywhere') {
		notices.push({
			key: 'signed_out_all',
			role: 'status',
			className: 'text-sm text-muted',
			text: 'Signed out everywhere. Every browser needs a new sign in.',
		})
	} else if (query['signed_out'] === '1') {
		notices.push({
			key: 'signed_out',
			role: 'status',
			className: 'text-sm text-muted',
			text: 'Signed out.',
		})
	}
	if (notices.length === 0) return null
	return (
		<div className="mb-6 space-y-3">
			{notices.map((item) => (
				<p key={item.key} role={item.role} className={item.className}>
					{item.text}
				</p>
			))}
		</div>
	)
}

async function SignInArea({
	searchParams,
}: {
	searchParams: PageProps<'/signin'>['searchParams']
}) {
	const query = await searchParams
	const next = safeReturnPath(query['next'])
	if (!query['signed_out']) {
		const signedInId = await sessionListenerId()
		if (signedInId !== null) redirect(next ?? '/account')
	}
	return (
		<>
			<Notices query={query} next={next} />
			<div className="rounded-card border border-line bg-surface p-6">
				<SignInForm next={next} />
			</div>
		</>
	)
}

function CardPlaceholder() {
	return (
		<div aria-hidden="true" className="h-[11.5rem] rounded-card border border-line bg-surface" />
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
						Get a 6-digit code by email, or use a saved passkey.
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
