import { failureRequestSchema } from '@shared/contract'
import { currentMailer } from '@/lib/email/resend-mailer'
import { jobFailureAlertEmail } from '@/lib/email/templates'
import { badJson, invalidBody, readJson } from '@/lib/http'
import { checkJobRequest } from '@/lib/job-auth'
import { CONTACT_EMAIL } from '@/lib/site'
import { listenerExists } from '@/lib/store/listeners'
import { recordRunFailure } from '@/lib/store/runs'

export async function POST(request: Request): Promise<Response> {
	const denied = await checkJobRequest(request)
	if (denied) return denied

	const json = await readJson(request)
	if (!json.ok) return badJson()
	const parsed = failureRequestSchema.safeParse(json.body)
	if (!parsed.success) return invalidBody(parsed.error)

	if (!(await listenerExists(parsed.data.listenerId))) {
		return Response.json({ error: 'Unknown listener.' }, { status: 404 })
	}
	await recordRunFailure(parsed.data)
	if (process.env['RESEND_API_KEY']) {
		const to = process.env['DIFFCAST_ALERT_EMAIL'] ?? CONTACT_EMAIL
		try {
			await currentMailer().send(
				jobFailureAlertEmail({
					to,
					listenerId: parsed.data.listenerId,
					date: parsed.data.date,
					step: parsed.data.step,
					message: parsed.data.message,
				})
			)
		} catch (error) {
			console.error('failure alert email failed', error)
		}
	}
	return Response.json({ ok: true })
}
