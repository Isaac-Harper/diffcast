import type { NextConfig } from 'next'

const GLOBAL_HEADERS = [
	{ key: 'X-Frame-Options', value: 'DENY' },
	{ key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
	{ key: 'X-Content-Type-Options', value: 'nosniff' },
	{ key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
]

const LONG_CACHE = [
	{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' },
]

const NO_REFERRER = [{ key: 'Referrer-Policy', value: 'no-referrer' }]

const nextConfig: NextConfig = {
	cacheComponents: true,
	partialPrefetching: true,
	async redirects() {
		return [
			{
				source: '/:path((?!api/cron/).*)',
				has: [{ type: 'host', value: 'diffcast-fm.vercel.app' }],
				destination: 'https://diffcast.fm/:path',
				permanent: true,
			},
		]
	},
	async headers() {
		return [
			{ source: '/:path*', headers: GLOBAL_HEADERS },
			{ source: '/oauth/authorize', headers: NO_REFERRER },
			{ source: '/l/:path*', headers: NO_REFERRER },
			{ source: '/e/:path*', headers: NO_REFERRER },
			{ source: '/welcome', headers: NO_REFERRER },
			{ source: '/signin/confirm', headers: NO_REFERRER },
			{ source: '/sample/:path*', headers: LONG_CACHE },
		]
	},
	turbopack: {
		rules: {
			'*.css': {
				loaders: ['@tailwindcss/turbopack'],
				as: '*.css',
			},
		},
	},
}

export default nextConfig
