import type { Metadata } from 'next'
import { requireSession } from '@/lib/auth'
import { businessReport } from '@/lib/business'
import { businessCounts, signupsByRef } from '@/lib/store/business'
import { BusinessView } from './business-view'

export const metadata: Metadata = { title: 'Business' }

export default async function BusinessPage() {
	await requireSession()
	const [counts, refs] = await Promise.all([businessCounts(), signupsByRef()])
	return <BusinessView report={businessReport(counts)} refs={refs} />
}
