import { Button } from '@ui-sdk/react/button'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { CONTACT_EMAIL } from '@/lib/site'
import { TrackedLink } from './browser-events'
import { Wordmark } from './wordmark'

export const CONTAINER = 'mx-auto w-full max-w-6xl px-5 sm:px-8'

export const COLUMNS = 'grid gap-x-16 lg:grid-cols-[1.35fr_1fr]'

export const ROW = `${COLUMNS} gap-y-10`

export type HeaderVariant = 'default' | 'start' | 'signin' | 'account'

export function SiteHeader({
	variant = 'default',
	actions,
}: {
	variant?: HeaderVariant
	actions?: ReactNode
}) {
	const showSignIn = variant === 'default' || variant === 'start'
	const showStart = variant === 'default' || variant === 'signin'
	return (
		<header className="border-b border-line">
			<a
				href="#content"
				className="sr-only rounded-control bg-fg px-3 py-2 text-sm font-medium text-bg no-underline focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-10"
			>
				Skip to content
			</a>
			<div className={`${CONTAINER} flex h-16 items-center`}>
				<Link href="/" className="no-underline" aria-label="Diffcast home">
					<Wordmark className="text-xl" />
				</Link>
				{actions !== undefined ? (
					<div className="ml-auto flex items-center gap-5">{actions}</div>
				) : (
					(showSignIn || showStart) && (
						<div className="ml-auto flex items-center gap-5">
							{showSignIn && (
								<TrackedLink
									location="header"
									href="/signin"
									className="text-sm text-muted no-underline hover:text-fg"
								>
									Sign in
								</TrackedLink>
							)}
							{showStart && (
								<Button
									data-variant="solid"
									render={<TrackedLink location="header" href="/start" />}
								>
									Start
								</Button>
							)}
						</div>
					)
				)}
			</div>
		</header>
	)
}

export function SiteFooter() {
	return (
		<footer className="mt-auto border-t border-line">
			<div
				className={`${CONTAINER} flex flex-col gap-6 py-10 text-sm sm:flex-row sm:items-center sm:justify-between`}
			>
				<Wordmark className="text-xl" />
				<div className="flex flex-wrap items-center gap-x-6 gap-y-2">
					<nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
						<TrackedLink
							location="footer"
							href="/agents"
							className="text-muted no-underline hover:text-fg"
						>
							Agents
						</TrackedLink>
						<Link href="/terms" className="text-muted no-underline hover:text-fg">
							Terms
						</Link>
						<Link href="/privacy" className="text-muted no-underline hover:text-fg">
							Privacy
						</Link>
						<TrackedLink
							location="footer"
							href="/signin"
							className="text-muted no-underline hover:text-fg"
						>
							Sign in
						</TrackedLink>
						<a href={`mailto:${CONTACT_EMAIL}`} className="text-muted no-underline hover:text-fg">
							Feedback
						</a>
						<a
							href="https://x.com/IsaacTheHarper"
							rel="noreferrer"
							className="text-muted no-underline hover:text-fg"
						>
							Made by Isaac Harper
						</a>
					</nav>
					<span className="text-muted">© 2026 Diffcast</span>
				</div>
			</div>
		</footer>
	)
}
