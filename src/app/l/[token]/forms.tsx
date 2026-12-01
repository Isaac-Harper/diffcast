'use client'

import { useActionState } from 'react'
import { FormStatus } from '@/app/components/form-status'
import { SubmitButton } from '@/app/components/submit-button'
import { IDLE } from '@/lib/form-result'
import { emailMySignInLink } from './actions'

export function SignInLinkForm({ token }: { token: string }) {
	const [result, action] = useActionState(emailMySignInLink, IDLE)
	return (
		<form action={action} className="flex flex-wrap items-center gap-3 pt-2">
			<input type="hidden" name="token" value={token} />
			<SubmitButton>Email me a sign in link</SubmitButton>
			{result.status === 'idle' ? (
				<span className="text-sm text-muted">
					For billing, your stack, feed links and coding agents.
				</span>
			) : (
				<FormStatus status={result.status} message={result.message} />
			)}
		</form>
	)
}
