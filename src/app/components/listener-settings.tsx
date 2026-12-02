'use client'

import { useActionState, useEffect, useRef } from 'react'
import { trackEvent } from '@/lib/analytics-client'
import type { ListenerSurface } from '@/lib/analytics-schema'
import type { FormResult } from '@/lib/form-result'
import { IDLE } from '@/lib/form-result'
import type { InterestRow } from '@/lib/interests'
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
	trackClientSurface,
	compact = false,
}: {
	action: SettingsAction
	hidden?: Readonly<Record<string, string>>
	interests: readonly InterestRow[]
	trackClientSurface?: ListenerSurface
	compact?: boolean
}) {
	const [result, formAction] = useActionState(action, IDLE)
	const pendingCounts = useRef<{ count: number; active_count: number } | null>(null)

	useEffect(() => {
		if (!trackClientSurface || result.status !== 'saved' || !pendingCounts.current) return
		const counts = pendingCounts.current
		pendingCounts.current = null
		trackEvent('interests_saved', { surface: trackClientSurface, ...counts })
	}, [result, trackClientSurface])

	function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
		if (!trackClientSurface) return
		const data = new FormData(event.currentTarget)
		const topics = data.getAll('topic').filter((value) => typeof value === 'string' && value.trim())
		const actives = data.getAll('active').filter((value) => value === 'true')
		pendingCounts.current = { count: topics.length, active_count: actives.length }
	}

	return (
		<form action={formAction} onSubmit={handleSubmit} className="space-y-4">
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
	trackClientSurface,
	hideLabel = false,
}: {
	action: SettingsAction
	hidden?: Readonly<Record<string, string>>
	days: readonly number[]
	trackClientSurface?: ListenerSurface
	hideLabel?: boolean
}) {
	const [result, formAction] = useActionState(action, IDLE)
	const pendingCount = useRef<number | null>(null)

	useEffect(() => {
		if (!trackClientSurface || result.status !== 'saved' || pendingCount.current === null) return
		const count = pendingCount.current
		pendingCount.current = null
		trackEvent('days_saved', { surface: trackClientSurface, count })
	}, [result, trackClientSurface])

	function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
		if (!trackClientSurface) return
		const data = new FormData(event.currentTarget)
		pendingCount.current = data.getAll('days').length
	}

	return (
		<form action={formAction} onSubmit={handleSubmit} className="space-y-4">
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
