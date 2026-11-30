import { Button } from '@ui-sdk/react/button'
import Link from 'next/link'
import { CONTAINER, ROW } from '../components/site-chrome'
import { Episode } from './episode'

export function Hero() {
	return (
		<section className={`${CONTAINER} ${ROW} pt-14 pb-16 sm:pt-20 sm:pb-24`}>
			<div className="flex flex-col justify-between gap-8">
				<div className="space-y-8">
					<h1 className="text-display font-semibold">What changed since yesterday.</h1>
					<p className="max-w-[30ch] text-xl leading-8 text-pretty">
						A ten minute news podcast for developers, made every morning from the topics you pick.
					</p>
					<Button data-variant="solid" data-size="lg" render={<Link href="/start" />}>
						Start for $25 a month
					</Button>
				</div>
				<p className="max-w-[40ch] leading-7 text-pretty text-muted">
					One plan. Cancel any time. Refunds within 7 days of your first charge. Pro is coming at
					$39 a month, with fifteen minute episodes.
				</p>
			</div>
			<Episode />
		</section>
	)
}
