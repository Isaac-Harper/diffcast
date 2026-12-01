import { checkCronRequest } from '@/lib/cron-auth'
import { alertOverdueEpisodes } from '@/lib/overdue-alert'

export const maxDuration = 30

export async function GET(request: Request): Promise<Response> {
	const denied = checkCronRequest(request)
	if (denied) return denied

	return Response.json(await alertOverdueEpisodes(new Date()))
}
