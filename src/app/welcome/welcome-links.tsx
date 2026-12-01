'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { FeedLinks } from '@/app/components/feed-links'
import { FormStatus } from '@/app/components/form-status'
import { SubmitButton } from '@/app/components/submit-button'
import { revealWelcomeLinks } from './actions'
import type { WelcomeResult } from './actions'

export function WelcomeLinks({ sessionId }: { sessionId: string }) {
	const [result, action] = useActionState<WelcomeResult, FormData>(revealWelcomeLinks, {
		status: 'idle',
	})
	if (result.status === 'issued') {
		return (
			<div className="space-y-4">
				<FeedLinks feedUrl={result.feedUrl} pageUrl={result.pageUrl} />
				<Link
					href="/account"
					data-slot="button"
					data-variant="solid"
					className="inline-flex items-center px-4 text-sm font-medium"
				>
					Open your account
				</Link>
			</div>
		)
	}
	return (
		<form action={action} className="space-y-3">
			<input type="hidden" name="sessionId" value={sessionId} />
			<SubmitButton variant="solid" size="lg">
				Show my feed link
			</SubmitButton>
			{result.status === 'error' && <FormStatus status="error" message={result.message} />}
			<p className="text-sm text-muted">Shown once on this page. Also in your welcome email.</p>
		</form>
	)
}
