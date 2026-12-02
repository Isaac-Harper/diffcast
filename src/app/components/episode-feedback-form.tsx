'use client'

import { Field, FieldLabel } from '@ui-sdk/react/field'
import { Textarea } from '@ui-sdk/react/textarea'
import { useActionState, useEffect, useRef } from 'react'
import { trackEvent } from '@/lib/analytics-client'
import type { ListenerSurface } from '@/lib/analytics-schema'
import type { Listened, Useful } from '@/lib/episode-types'
import { IDLE } from '@/lib/form-result'
import { ChoiceGroup } from './choice-group'
import { FormStatus } from './form-status'
import { HiddenFields } from './listener-settings'
import type { SettingsAction } from './listener-settings'
import { SubmitButton } from './submit-button'

const LISTENED_OPTIONS = [
	{ value: 'yes', label: 'Yes' },
	{ value: 'partly', label: 'Partly' },
	{ value: 'no', label: 'No' },
]

const USEFUL_OPTIONS = [
	{ value: 'up', label: 'Useful' },
	{ value: 'down', label: 'Not useful' },
]

function EpisodeChoice({
	name,
	heading,
	episodeDate,
	options,
	defaultValue,
}: {
	name: string
	heading: string
	episodeDate: string
	options: readonly { value: string; label: string }[]
	defaultValue: string | null
}) {
	return (
		<div className="space-y-1.5">
			<p aria-hidden="true" className="text-sm font-medium">
				{heading}
			</p>
			<ChoiceGroup
				name={name}
				label={`${heading} (${episodeDate})`}
				labelHidden
				options={options}
				defaultValue={defaultValue}
			/>
		</div>
	)
}

export function FeedbackForm({
	action,
	hidden = {},
	episodeId,
	episodeDate,
	current,
	trackClientSurface,
	borderless = false,
}: {
	action: SettingsAction
	hidden?: Readonly<Record<string, string>>
	episodeId: number
	episodeDate: string
	current: { listened: Listened; useful: Useful | null; note: string } | null
	trackClientSurface?: ListenerSurface
	borderless?: boolean
}) {
	const [result, formAction] = useActionState(action, IDLE)
	const pendingPayload = useRef<{ listened: string; useful: string; has_note: boolean } | null>(
		null
	)

	useEffect(() => {
		if (!trackClientSurface || result.status !== 'saved' || !pendingPayload.current) return
		const payload = pendingPayload.current
		pendingPayload.current = null
		trackEvent('episode_feedback_saved', { surface: trackClientSurface, ...payload })
	}, [result, trackClientSurface])

	function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
		if (!trackClientSurface) return
		const data = new FormData(event.currentTarget)
		const listened = String(data.get('listened') ?? 'unset')
		const useful = String(data.get('useful') ?? 'unset')
		const note = String(data.get('note') ?? '').trim()
		pendingPayload.current = { listened, useful, has_note: note.length > 0 }
	}

	return (
		<form
			action={formAction}
			onSubmit={handleSubmit}
			className={borderless ? 'space-y-4' : 'space-y-4 border-t border-line pt-4'}
		>
			<HiddenFields fields={hidden} />
			<input type="hidden" name="episodeId" value={episodeId} />
			<EpisodeChoice
				name="listened"
				heading="Did you listen?"
				episodeDate={episodeDate}
				options={LISTENED_OPTIONS}
				defaultValue={current?.listened ?? null}
			/>
			<EpisodeChoice
				name="useful"
				heading="Useful?"
				episodeDate={episodeDate}
				options={USEFUL_OPTIONS}
				defaultValue={current?.useful ?? null}
			/>
			<Field name="note">
				<FieldLabel className="sr-only">Feedback note ({episodeDate})</FieldLabel>
				<Textarea
					rows={2}
					maxLength={2000}
					defaultValue={current?.note ?? ''}
					placeholder="What should tomorrow do differently?"
				/>
			</Field>
			<div className="flex flex-wrap items-center gap-3">
				<SubmitButton>Send feedback</SubmitButton>
				<FormStatus status={result.status} message={result.message} />
			</div>
		</form>
	)
}
