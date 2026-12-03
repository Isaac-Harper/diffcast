import { creditRequestSchema } from '@shared/contract'
import { alertLowCredit } from '@/lib/credit-alert'
import { badJson, invalidBody, readJson } from '@/lib/http'
import { checkJobRequest } from '@/lib/job-auth'

export async function POST(request: Request): Promise<Response> {
	const denied = await checkJobRequest(request)
	if (denied) return denied

	const json = await readJson(request)
	if (!json.ok) return badJson()
	const parsed = creditRequestSchema.safeParse(json.body)
	if (!parsed.success) return invalidBody(parsed.error)

	return Response.json(await alertLowCredit(parsed.data))
}
