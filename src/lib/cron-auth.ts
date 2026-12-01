import { verifyJobToken } from './job-auth'

export const MIN_CRON_SECRET_LENGTH = 16

export function cronSecret(env: Record<string, string | undefined> = process.env): string | null {
	const value = env['CRON_SECRET']
	if (!value || value.length < MIN_CRON_SECRET_LENGTH) return null
	return value
}

export function checkCronRequest(request: Request): Response | null {
	if (verifyJobToken(request.headers.get('authorization'), cronSecret())) return null
	return Response.json({ error: 'Unauthorized' }, { status: 401 })
}
