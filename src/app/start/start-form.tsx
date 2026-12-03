'use client'

import { Field, FieldDescription, FieldLabel } from '@ui-sdk/react/field'
import { Input } from '@ui-sdk/react/input'
import { Textarea } from '@ui-sdk/react/textarea'
import Link from 'next/link'
import { useActionState, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { DaysField } from '@/app/components/days-field'
import { FormStatus } from '@/app/components/form-status'
import { SubmitButton } from '@/app/components/submit-button'
import { MAX_INTERESTS_TEXT, MAX_STACK_TEXT } from '@/lib/signup'
import { startCheckout } from './actions'
import type { StartResult } from './actions'

const IDLE: StartResult = { status: 'idle', message: '' }
const DEFAULT_START_DAYS = [1, 2, 3, 4, 5] as const

function subscribeNever(): () => void {
	return () => undefined
}

function browserTimeZone(): string {
	return Intl.DateTimeFormat().resolvedOptions().timeZone
}

export function StartForm({
	timeZones,
	children,
}: {
	timeZones: readonly string[]
	children?: ReactNode
}) {
	const [result, action] = useActionState(startCheckout, IDLE)
	const detectedZone = useSyncExternalStore(subscribeNever, browserTimeZone, () => '')
	const [zone, setZone] = useState<string | null>(null)

	return (
		<form action={action} className="space-y-6">
			<Field name="interests">
				<FieldLabel>What do you want to hear about? (optional)</FieldLabel>
				<Textarea
					rows={3}
					maxLength={MAX_INTERESTS_TEXT}
					placeholder="Postgres internals, Rust async, the Warriors, Oakland city council"
				/>
				<FieldDescription>
					One per line or comma separated: teams, places, markets, tools, companies. You can edit
					these later.
				</FieldDescription>
			</Field>
			<Field name="timezone">
				<FieldLabel>Time zone</FieldLabel>
				<Input
					required
					list="start-time-zones"
					autoComplete="off"
					spellCheck={false}
					maxLength={100}
					value={zone ?? detectedZone}
					onValueChange={setZone}
				/>
				<datalist id="start-time-zones">
					{timeZones.map((timeZone) => (
						<option key={timeZone} value={timeZone} />
					))}
				</datalist>
				<FieldDescription>Episodes arrive early in the morning in this time zone.</FieldDescription>
			</Field>
			<DaysField
				defaultDays={DEFAULT_START_DAYS}
				description="Weekdays are the daily news. Turn on Saturday for a weekly recap, Sunday for the week ahead."
			/>
			<Field name="stack">
				<FieldLabel>Your stack (optional)</FieldLabel>
				<Textarea
					rows={4}
					spellCheck={false}
					maxLength={MAX_STACK_TEXT}
					className="font-mono text-sm"
					placeholder="package.json, requirements.txt, Cargo.toml, go.mod, or one package per line"
				/>
				<FieldDescription>
					If you paste a package.json or a list of packages, you get a segment on days one of them
					changes.
				</FieldDescription>
			</Field>
			<Field name="email">
				<FieldLabel>Email</FieldLabel>
				<Input type="email" required autoComplete="email" spellCheck={false} maxLength={320} />
				<FieldDescription>Your feed link and sign in links go here.</FieldDescription>
			</Field>
			<div className="honeypot" aria-hidden="true">
				<label>
					Website
					<input type="text" name="website" tabIndex={-1} autoComplete="off" />
				</label>
			</div>
			{children}
			<div className="space-y-3">
				<div className="flex flex-wrap items-center gap-4">
					<SubmitButton variant="solid" size="lg">
						Continue to payment
					</SubmitButton>
					{result.status === 'error' && <FormStatus status="error" message={result.message} />}
				</div>
				{result.status === 'existing' && (
					<p role="alert" className="text-sm">
						{result.message}{' '}
						<Link href="/signin" className="font-medium">
							Sign in
						</Link>
					</p>
				)}
				<p className="text-sm text-muted">
					$29 a month, charged today through Stripe. Cancel any time. Full refund within 7 days. By
					continuing you agree to the{' '}
					<Link href="/terms" className="text-fg">
						terms
					</Link>
					.
				</p>
			</div>
		</form>
	)
}
