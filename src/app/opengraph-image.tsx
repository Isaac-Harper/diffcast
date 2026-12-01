import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import { ShareCard } from './brand-image'

export const alt = 'Diffcast: what changed since yesterday.'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

function font(file: string): Buffer {
	return readFileSync(join(process.cwd(), 'assets', 'fonts', file))
}

export default function Image() {
	return new ImageResponse(<ShareCard />, {
		...size,
		fonts: [
			{ name: 'Geist', data: font('Geist-SemiBold.ttf'), style: 'normal', weight: 600 },
			{ name: 'Geist Mono', data: font('GeistMono-SemiBold.ttf'), style: 'normal', weight: 600 },
		],
	})
}
