import { Button } from '@ui-sdk/react/button'
import { headers } from 'next/headers'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { shareAudioPath, shareStartPath } from '@/lib/episode-share'
import { formatDate } from '@/lib/format'
import { shareAccess } from '@/lib/share-access'
import { findSharedEpisode } from '@/lib/store/episode-shares'
import { forwardedIp } from '@/lib/throttle'
import { SharedEpisodeCard } from './shared-episode-card'

type Params = PageProps<'/e/[shareId]'>['params']
type SearchParams = PageProps<'/e/[shareId]'>['searchParams']

export function GetYourOwn({ href }: { href: string }) {
	return (
		<Button data-variant="solid" render={<Link href={href} />}>
			Get your own
		</Button>
	)
}

export async function ShareCta({ searchParams }: { searchParams: SearchParams }) {
	return <GetYourOwn href={shareStartPath((await searchParams)['ref'])} />
}

export async function SharedEpisodeView({ params }: { params: Params }) {
	const { shareId } = await params
	const headerList = await headers()
	await connection()
	const access = await shareAccess(
		forwardedIp(headerList.get('x-forwarded-for')),
		shareId,
		findSharedEpisode
	)
	if (!('found' in access)) notFound()
	const episode = access.found
	return (
		<SharedEpisodeCard
			episode={episode}
			date={formatDate(episode.publishedOn)}
			audioSrc={shareAudioPath(shareId)}
		/>
	)
}
