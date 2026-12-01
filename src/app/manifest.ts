import type { MetadataRoute } from 'next'
import { SITE_NAME } from '@/lib/site'

export default function manifest(): MetadataRoute.Manifest {
	return {
		name: SITE_NAME,
		start_url: '/',
		display: 'browser',
		background_color: '#111415',
		theme_color: '#111415',
		icons: [
			{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
			{ src: '/apple-icon', sizes: '180x180', type: 'image/png' },
		],
	}
}
