'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

const INTERVAL_MS = 3000
const MAX_ATTEMPTS = 10

export function PendingRefresh() {
	const router = useRouter()
	const [attempts, setAttempts] = useState(0)
	const waiting = attempts < MAX_ATTEMPTS

	useEffect(() => {
		if (!waiting) return
		const timer = setTimeout(() => {
			setAttempts((count) => count + 1)
			router.refresh()
		}, INTERVAL_MS)
		return () => clearTimeout(timer)
	}, [attempts, waiting, router])

	return (
		<p role="status" className="card mt-8 text-pretty">
			{waiting
				? 'Finishing up your subscription. This page updates by itself.'
				: 'Finishing up your subscription. Refresh in a moment.'}
		</p>
	)
}
