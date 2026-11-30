import { Button } from '@ui-sdk/react/button'
import type { Metadata } from 'next'
import Link from 'next/link'
import { SiteFooter, SiteHeader } from './components/site-chrome'
import { StatusPage } from './components/status-page'

export const metadata: Metadata = {
	title: 'Not found',
	robots: { index: false, follow: false },
}

export default function NotFound() {
	return (
		<>
			<SiteHeader />
			<StatusPage eyebrow="404" heading="This link no longer works.">
				<Button data-variant="solid" render={<Link href="/signin" />}>
					Sign in for a new one
				</Button>
				<Link href="/" className="text-sm text-muted hover:text-fg">
					Diffcast home
				</Link>
			</StatusPage>
			<SiteFooter />
		</>
	)
}
