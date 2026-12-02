'use client'

import { Field, FieldLabel } from '@ui-sdk/react/field'
import { Textarea } from '@ui-sdk/react/textarea'
import { useActionState, useEffect, useRef } from 'react'
import { trackEvent } from '@/lib/analytics-client'
import type { ListenerSurface } from '@/lib/analytics-schema'
import { IDLE } from '@/lib/form-result'
import { MAX_FEEDBACK_MESSAGE } from '@/lib/product-feedback'
import { ChoiceGroup } from './choice-group'
import { FormStatus } from './form-status'
import { HiddenFields } from './listener-settings'
import type { SettingsAction } from './listener-settings'
import { SubmitButton } from './submit-button'

const KIND_OPTIONS = [
	{ value: 'bug', label: 'Bug' },
	{ value: 'idea', label: 'Idea' },
	{ value: 'other', label: 'Other' },
]

export function ProductFeedbackForm({
	action,
	hidden = {},
	trackClientSurface,
}: {
	action: SettingsAction
	hidden?: Readonly<Record<string, string>>
	trackClientSurface?: ListenerSurface
}) {
	const [result, formAction] = useActionState(action, IDLE)
	const pendingKind = useRef<string | null>(null)

	useEffect(() => {
		if (!trackClientSurface || result.status !== 'saved' || !pendingKind.current) return
		const kind = pendingKind.current
		pendingKind.current = null
		trackEvent('product_feedback_sent', { surface: trackClientSurface, kind })
	}, [result, trackClientSurface])

	function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
		if (!trackClientSurface) return
		const data = new FormData(event.currentTarget)
		pendingKind.current = String(data.get('kind') ?? 'other')
	}

	return (
		<form action={formAction} onSubmit={handleSubmit} className="space-y-4">
			<HiddenFields fields={hidden} />
			<ChoiceGroup
				name="kind"
				label="Kind of feedback"
				options={KIND_OPTIONS}
				defaultValue="other"
				required
			/>
			<Field name="message">
				<FieldLabel>Message</FieldLabel>
				<Textarea
					rows={4}
					required
					maxLength={MAX_FEEDBACK_MESSAGE}
					placeholder="What broke, what would help, or anything else."
				/>
			</Field>
			<div className="flex flex-wrap items-center gap-3">
				<SubmitButton variant="solid">Send</SubmitButton>
				<FormStatus status={result.status} message={result.message} />
			</div>
		</form>
	)
}
