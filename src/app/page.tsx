import { SiteFooter, SiteHeader } from './components/site-chrome'
import { Faq } from './landing/faq'
import { Hero } from './landing/hero'

export default function Home() {
	return (
		<>
			<SiteHeader />
			<main>
				<Hero />
				<Faq />
			</main>
			<SiteFooter />
		</>
	)
}
