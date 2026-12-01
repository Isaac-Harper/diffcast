import { dueResponseSchema } from '@shared/contract'
import { checkJobRequest } from '@/lib/job-auth'
import { dueListeners } from '@/lib/jobs'

export const maxDuration = 30

export async function GET(request: Request): Promise<Response> {
	const denied = await checkJobRequest(request)
	if (denied) return denied

	const params = new URL(request.url).searchParams
	const given = params.get('now')
	const now = given === null ? new Date() : new Date(given)
	if (Number.isNaN(now.getTime())) {
		return Response.json({ error: 'now must be an ISO instant.' }, { status: 400 })
	}
	const rawLimit = params.get('limit')
	let limit: number | undefined
	if (rawLimit !== null) {
		const parsed = Number(rawLimit)
		if (!Number.isInteger(parsed) || parsed < 1 || parsed > 500) {
			return Response.json({ error: 'limit must be an integer from 1 to 500.' }, { status: 400 })
		}
		limit = parsed
	}

	const body = dueResponseSchema.parse({ listeners: await dueListeners(now, limit) })
	return Response.json(body)
}
