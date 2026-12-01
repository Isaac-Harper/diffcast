import type { Metadata } from 'next'
import { RecordOnView } from './components/browser-events'
import { LandingCta, SessionHeader } from './components/session-chrome'
import { CONTAINER, ROW, SiteFooter } from './components/site-chrome'
import { Faq } from './landing/faq'
import { Hero } from './landing/hero'

export const metadata: Metadata = { alternates: { canonical: '/' } }

export default function Home() {
	return (
		<>
			<SessionHeader />
			<main id="content" tabIndex={-1} className="outline-none">
				<Hero />
				<Faq />
				<section className="border-t border-line">
					<div className={`${CONTAINER} ${ROW} items-center py-14 sm:py-16`}>
						<div className="space-y-6">
							<p className="text-xl font-semibold tracking-tight text-balance">
								Tomorrow morning, made from what you follow.
							</p>
							<figure className="max-w-[44ch] border-l-2 border-line pl-4">
								<blockquote className="text-pretty text-muted">
									<p>I built Diffcast for my own mornings.</p>
									<p>It is the first thing I listen to every day.</p>
								</blockquote>
								<figcaption className="mt-2 font-mono text-xs text-muted">Isaac Harper</figcaption>
							</figure>
						</div>
						<LandingCta compact />
					</div>
				</section>
			</main>
			<SiteFooter />
			<RecordOnView kind="landing_view" />
		</>
	)
}
