'use client'

import { useActionState, useEffect, useRef } from 'react'
import { FormStatus } from '@/app/components/form-status'
import { SubmitButton } from '@/app/components/submit-button'
import { trackEvent } from '@/lib/analytics-client'
import { IDLE } from '@/lib/form-result'
import { emailMySignInLink } from './actions'

export function SignInLinkForm({ token }: { token: string }) {
	const [result, action] = useActionState(emailMySignInLink, IDLE)
	const submitted = useRef(false)

	useEffect(() => {
		if (result.status === 'saved' && submitted.current) {
			submitted.current = false
			trackEvent('signin_requested', { source: 'listener_page' })
		}
	}, [result])

	return (
		<form
			action={action}
			onSubmit={() => {
				submitted.current = true
			}}
			className="flex flex-wrap items-center gap-3 pt-2"
		>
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
