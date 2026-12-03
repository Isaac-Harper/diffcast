import { LandingCta } from '../components/session-chrome'
import { CONTAINER, ROW } from '../components/site-chrome'
import { Episode } from './episode'

export function Hero() {
	return (
		<section className={`${CONTAINER} pt-14 pb-16 sm:pt-20 sm:pb-24`}>
			<div className={`${ROW} items-start lg:items-baseline`}>
				<h1 className="text-display font-semibold lg:max-xl:text-[4rem]">
					<span className="block">What changed</span>{' '}
					<span className="block">since yesterday.</span>
				</h1>
				<div className="space-y-6">
					<p className="max-w-[32ch] text-xl leading-8 text-pretty">
						An eight minute news podcast for developers, made every morning from whatever you
						follow, tech or not.
					</p>
					<LandingCta />
				</div>
			</div>
			<div className="mt-12 sm:mt-16">
				<Episode />
			</div>
		</section>
	)
}
