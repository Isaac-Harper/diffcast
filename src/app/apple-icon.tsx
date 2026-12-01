import { ImageResponse } from 'next/og'
import { BrandMark } from './brand-image'

export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

export default function Icon() {
	return new ImageResponse(<BrandMark size={180} />, size)
}
