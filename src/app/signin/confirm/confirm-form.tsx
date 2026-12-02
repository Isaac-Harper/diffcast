'use client'

import { SubmitButton } from '@/app/components/submit-button'
import { trackEvent } from '@/lib/analytics-client'
import { confirmSignIn } from '../actions'

export function ConfirmSignInSubmit({ token, next }: { token: string; next: string | null }) {
	return (
		<form
			action={confirmSignIn}
			onSubmit={() => trackEvent('signin_completed', { method: 'magic_link' })}
			className="mt-8"
		>
			<input type="hidden" name="token" value={token} />
			{next && <input type="hidden" name="next" value={next} />}
			<SubmitButton variant="solid" size="lg">
				Sign in to Diffcast
			</SubmitButton>
		</form>
	)
}
