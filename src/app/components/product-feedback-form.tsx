'use client'

import { Field, FieldLabel } from '@ui-sdk/react/field'
import { Textarea } from '@ui-sdk/react/textarea'
import { useActionState } from 'react'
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
}: {
	action: SettingsAction
	hidden?: Readonly<Record<string, string>>
}) {
	const [result, formAction] = useActionState(action, IDLE)
	return (
		<form action={formAction} className="space-y-4">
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
