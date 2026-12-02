'use client'

import { browserSupportsWebAuthn, startAuthentication } from '@simplewebauthn/browser'
import type { PublicKeyCredentialRequestOptionsJSON } from '@simplewebauthn/browser'
import { Button } from '@ui-sdk/react/button'
import { Field, FieldLabel } from '@ui-sdk/react/field'
import { Input } from '@ui-sdk/react/input'
import { OTPInput, OTPInputGroup, OTPInputSeparator, OTPInputSlot } from '@ui-sdk/react/otp-input'
import { Separator } from '@ui-sdk/react/separator'
import { useActionState, useEffect, useState, useSyncExternalStore } from 'react'
import { FormStatus } from '@/app/components/form-status'
import { SubmitButton } from '@/app/components/submit-button'
import { requestSignIn, verifySignInCode } from './actions'
import type { SignInResult } from './actions'

const IDLE: SignInResult = { status: 'idle', message: '' }
const RESEND_SECONDS = 30
const NOOP_SUBSCRIBE = () => () => {}

export function SignInForm({ next }: { next: string | null }) {
	const [sentState, sendAction] = useActionState(requestSignIn, IDLE)
	const [codeState, verifyAction] = useActionState(verifySignInCode, IDLE)
	const [editingEmail, setEditingEmail] = useState(false)
	const [cooldown, setCooldown] = useState(0)
	const passkeySupported = useSyncExternalStore(
		NOOP_SUBSCRIBE,
		() => browserSupportsWebAuthn(),
		() => false
	)
	const [passkeyBusy, setPasskeyBusy] = useState(false)
	const [passkeyError, setPasskeyError] = useState<string | null>(null)

	useEffect(() => {
		if (cooldown <= 0) return
		const timer = setInterval(() => setCooldown((seconds) => Math.max(0, seconds - 1)), 1000)
		return () => clearInterval(timer)
	}, [cooldown])

	const activeEmail = !editingEmail && sentState.status === 'saved' ? sentState.email : undefined

	async function handlePasskeySignIn() {
		setPasskeyError(null)
		setPasskeyBusy(true)
		try {
			const optionsResponse = await fetch('/api/signin/passkey/options', { method: 'POST' })
			const options = (await optionsResponse.json()) as PublicKeyCredentialRequestOptionsJSON & {
				error?: string
			}
			if (!optionsResponse.ok) {
				setPasskeyError(options.error ?? 'Could not start passkey sign in.')
				return
			}
			const credential = await startAuthentication({ optionsJSON: options })
			const verifyResponse = await fetch('/api/signin/passkey/verify', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ challenge: options.challenge, response: credential, next }),
			})
			const verified = (await verifyResponse.json()) as {
				ok?: boolean
				redirectTo?: string
				error?: string
			}
			if (!verifyResponse.ok || !verified.ok) {
				setPasskeyError(verified.error ?? 'Passkey sign in failed.')
				return
			}
			window.location.assign(verified.redirectTo ?? '/account')
		} catch (error) {
			if (error instanceof Error && error.name === 'NotAllowedError') {
				setPasskeyError('Passkey prompt canceled.')
			} else {
				setPasskeyError('Passkey sign in failed. Use an email code instead.')
			}
		} finally {
			setPasskeyBusy(false)
		}
	}

	if (activeEmail) {
		return (
			<div className="space-y-5">
				<div className="space-y-1">
					<p className="text-sm font-medium">Check your email</p>
					<p role="status" className="text-sm text-pretty text-muted">
						If <span className="font-mono text-fg">{activeEmail}</span> has a subscription, a
						6-digit code and one-time link are on the way.
					</p>
				</div>

				<form action={verifyAction} className="space-y-4">
					<input type="hidden" name="email" value={activeEmail} />
					{next && <input type="hidden" name="next" value={next} />}
					<Field name="code">
						<FieldLabel>6-digit code</FieldLabel>
						<OTPInput
							name="code"
							maxLength={6}
							pattern="digits"
							autoComplete="one-time-code"
							required
							autoFocus
							aria-label="6-digit sign in code"
						>
							<OTPInputGroup>
								<OTPInputSlot index={0} />
								<OTPInputSlot index={1} />
								<OTPInputSlot index={2} />
							</OTPInputGroup>
							<OTPInputSeparator>-</OTPInputSeparator>
							<OTPInputGroup>
								<OTPInputSlot index={3} />
								<OTPInputSlot index={4} />
								<OTPInputSlot index={5} />
							</OTPInputGroup>
						</OTPInput>
					</Field>
					<div className="flex flex-wrap items-center gap-3">
						<SubmitButton variant="solid">Sign in</SubmitButton>
						<FormStatus status={codeState.status} message={codeState.message} />
					</div>
				</form>

				<Separator decorative />

				<div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
					<form
						action={sendAction}
						onSubmit={() => {
							setEditingEmail(false)
							setCooldown(RESEND_SECONDS)
						}}
					>
						<input type="hidden" name="email" value={activeEmail} />
						{next && <input type="hidden" name="next" value={next} />}
						<Button type="submit" data-variant="quiet" disabled={cooldown > 0}>
							{cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
						</Button>
					</form>
					<Button type="button" data-variant="quiet" onClick={() => setEditingEmail(true)}>
						Use a different email
					</Button>
				</div>
			</div>
		)
	}

	return (
		<div className="space-y-5">
			<form
				action={sendAction}
				onSubmit={() => {
					setEditingEmail(false)
					setCooldown(RESEND_SECONDS)
				}}
				className="space-y-4"
			>
				{next && <input type="hidden" name="next" value={next} />}
				<Field name="email">
					<FieldLabel>Email</FieldLabel>
					<Input
						type="email"
						inputMode="email"
						required
						autoComplete="email webauthn"
						spellCheck={false}
						maxLength={320}
						defaultValue={sentState.email ?? ''}
					/>
				</Field>
				<div className="flex flex-wrap items-center gap-3">
					<SubmitButton variant="solid">Continue with email</SubmitButton>
					<FormStatus status={sentState.status} message={sentState.message} />
				</div>
			</form>

			{passkeySupported && (
				<>
					<Separator decorative />
					<div className="space-y-2">
						<Button
							type="button"
							disabled={passkeyBusy}
							onClick={handlePasskeySignIn}
							className="w-full"
						>
							{passkeyBusy ? 'Checking passkey…' : 'Sign in with a passkey'}
						</Button>
						{passkeyError && <FormStatus status="error" message={passkeyError} />}
					</div>
				</>
			)}
		</div>
	)
}
