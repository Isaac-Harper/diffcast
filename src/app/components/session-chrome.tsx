import { Button } from '@ui-sdk/react/button'
import { Suspense } from 'react'
import { sessionListenerId } from '@/lib/listener-auth'
import { TrackedLink } from './browser-events'
import { SiteHeader } from './site-chrome'

function SignedOutHeaderActions() {
	return (
		<>
			<TrackedLink
				location="header"
				href="/signin"
				className="text-sm text-muted no-underline hover:text-fg"
			>
				Sign in
			</TrackedLink>
			<Button data-variant="solid" render={<TrackedLink location="header" href="/start" />}>
				Start
			</Button>
		</>
	)
}

async function ResolvedHeaderActions() {
	const listenerId = await sessionListenerId()
	if (listenerId !== null) {
		return (
			<Button data-variant="solid" render={<TrackedLink location="header" href="/account" />}>
				Your account
			</Button>
		)
	}
	return <SignedOutHeaderActions />
}

export function SessionHeader() {
	return (
		<SiteHeader
			actions={
				<Suspense fallback={<SignedOutHeaderActions />}>
					<ResolvedHeaderActions />
				</Suspense>
			}
		/>
	)
}

function SignedOutCta({ compact = false }: { compact?: boolean }) {
	const location = compact ? 'closing' : 'hero'
	return (
		<div className={compact ? 'space-y-3' : 'space-y-4'}>
			<Button
				data-variant="solid"
				data-size="lg"
				render={<TrackedLink location={location} href="/start" />}
			>
				Start for $29 a month
			</Button>
			<p className={`text-sm text-muted ${compact ? '' : 'text-balance'}`}>
				Cancel any time. Refunds within 7 days of your first charge.
			</p>
		</div>
	)
}

async function ResolvedLandingCta({ compact = false }: { compact?: boolean }) {
	const listenerId = await sessionListenerId()
	const location = compact ? 'closing' : 'hero'
	if (listenerId !== null) {
		return (
			<div className={compact ? 'space-y-3' : 'space-y-4'}>
				<Button
					data-variant="solid"
					data-size="lg"
					render={<TrackedLink location={location} href="/account" />}
				>
					Go to your account
				</Button>
				<p className={`text-sm text-muted ${compact ? '' : 'text-balance'}`}>
					Signed in. Listen to episodes or update your interests.
				</p>
			</div>
		)
	}
	return <SignedOutCta compact={compact} />
}

export function LandingCta({ compact = false }: { compact?: boolean }) {
	return (
		<Suspense fallback={<SignedOutCta compact={compact} />}>
			<ResolvedLandingCta compact={compact} />
		</Suspense>
	)
}
