'use client'

import { useActionState } from 'react'
import type { InterestRow } from '@/lib/interests'
import type { FormResult } from '@/lib/form-result'
import { IDLE } from '@/lib/form-result'
import { DaysField } from './days-field'
import { FormStatus } from './form-status'
import { InterestsEditor } from './interests-editor'
import { SubmitButton } from './submit-button'

export type SettingsAction = (previous: FormResult, form: FormData) => Promise<FormResult>

export function HiddenFields({ fields }: { fields: Readonly<Record<string, string>> }) {
	return Object.entries(fields).map(([name, value]) => (
		<input key={name} type="hidden" name={name} value={value} />
	))
}

export function InterestsForm({
	action,
	hidden = {},
	interests,
	compact = false,
}: {
	action: SettingsAction
	hidden?: Readonly<Record<string, string>>
	interests: readonly InterestRow[]
	compact?: boolean
}) {
	const [result, formAction] = useActionState(action, IDLE)
	return (
		<form action={formAction} className="space-y-4">
			<HiddenFields fields={hidden} />
			<InterestsEditor initial={interests} compact={compact} />
			<div className="flex flex-wrap items-center gap-3">
				<SubmitButton variant="solid">Save interests</SubmitButton>
				<FormStatus status={result.status} message={result.message} />
			</div>
		</form>
	)
}

export function DaysForm({
	action,
	hidden = {},
	days,
	hideLabel = false,
}: {
	action: SettingsAction
	hidden?: Readonly<Record<string, string>>
	days: readonly number[]
	hideLabel?: boolean
}) {
	const [result, formAction] = useActionState(action, IDLE)
	return (
		<form action={formAction} className="space-y-4">
			<HiddenFields fields={hidden} />
			<DaysField
				defaultDays={days}
				labelHidden={hideLabel}
				description="Weekdays are the daily news. Saturday recaps the week, Sunday looks ahead."
			/>
			<div className="flex flex-wrap items-center gap-3">
				<SubmitButton variant="solid">Save days</SubmitButton>
				<FormStatus status={result.status} message={result.message} />
			</div>
		</form>
	)
}
