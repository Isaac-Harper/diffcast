import type { ReactNode } from 'react'
import { CONTAINER } from './site-chrome'

export function StatusPage({
	eyebrow,
	heading,
	children,
}: {
	eyebrow: string
	heading: string
	children: ReactNode
}) {
	return (
		<main id="content" tabIndex={-1} className={`${CONTAINER} py-20 outline-none sm:py-28`}>
			<p className="font-mono text-sm text-muted">{eyebrow}</p>
			<h1 className="mt-3 max-w-[20ch] text-title font-semibold text-balance">{heading}</h1>
			<div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">{children}</div>
		</main>
	)
}
