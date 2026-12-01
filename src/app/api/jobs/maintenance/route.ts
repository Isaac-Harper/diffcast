import { checkJobRequest } from '@/lib/job-auth'
import { alertOverdueEpisodes } from '@/lib/overdue-alert'
import { purgeExpiredRecords } from '@/lib/store/maintenance'

export const maxDuration = 30

export async function POST(request: Request): Promise<Response> {
	const denied = await checkJobRequest(request)
	if (denied) return denied

	const purged = await purgeExpiredRecords()
	const overdue = await alertOverdueEpisodes(new Date())
	return Response.json({ purged, ...overdue })
}
