'use client'

import { Button } from '@ui-sdk/react/button'
import Link from 'next/link'
import { SiteFooter, SiteHeader } from './components/site-chrome'
import { StatusPage } from './components/status-page'
import './globals.css'

export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
	return (
		<html lang="en" className="h-full antialiased">
			<body className="flex min-h-full flex-col">
				<title>Error · Diffcast</title>
				<SiteHeader />
				<StatusPage eyebrow="Error" heading="Something went wrong.">
					<Button data-variant="solid" onClick={retry}>
						Try again
					</Button>
					<Link href="/" className="text-sm text-muted hover:text-fg">
						Diffcast home
					</Link>
				</StatusPage>
				<SiteFooter />
			</body>
		</html>
	)
}
