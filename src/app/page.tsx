import type { Metadata } from 'next'
import { RecordOnView } from './components/browser-events'
import { SiteFooter, SiteHeader } from './components/site-chrome'
import { Faq } from './landing/faq'
import { Hero } from './landing/hero'

export const metadata: Metadata = { alternates: { canonical: '/' } }

export default function Home() {
	return (
		<>
			<SiteHeader />
			<main>
				<Hero />
				<Faq />
			</main>
			<SiteFooter />
			<RecordOnView kind="landing_view" />
		</>
	)
}
