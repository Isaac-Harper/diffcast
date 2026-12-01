'use client'

import { browserSupportsWebAuthn, startRegistration } from '@simplewebauthn/browser'
import type { PublicKeyCredentialCreationOptionsJSON } from '@simplewebauthn/browser'
import { Button } from '@ui-sdk/react/button'
import { useRouter } from 'next/navigation'
import { useState, useSyncExternalStore } from 'react'
import { FormStatus } from '@/app/components/form-status'
import { SubmitButton } from '@/app/components/submit-button'
import { formatInstant } from '@/lib/format'
import type { PasskeySummary } from '@/lib/store/passkeys'
import { removePasskey } from './actions'

const NOOP_SUBSCRIBE = () => () => {}

function defaultDeviceLabel(): string {
	if (typeof navigator === 'undefined') return 'This device'
	const ua = navigator.userAgent
	if (/iPhone/.test(ua)) return 'iPhone'
	if (/iPad/.test(ua)) return 'iPad'
	if (/Macintosh/.test(ua)) return 'Mac'
	if (/Android/.test(ua)) return 'Android'
	if (/Windows/.test(ua)) return 'Windows'
	return 'This device'
}

export function PasskeysSection({ passkeys }: { passkeys: readonly PasskeySummary[] }) {
	const router = useRouter()
	const supported = useSyncExternalStore(
		NOOP_SUBSCRIBE,
		() => browserSupportsWebAuthn(),
		() => false
	)
	const [busy, setBusy] = useState(false)
	const [status, setStatus] = useState<{ kind: 'idle' | 'saved' | 'error'; message: string }>({
		kind: 'idle',
		message: '',
	})

	async function handleAddPasskey() {
		setStatus({ kind: 'idle', message: '' })
		setBusy(true)
		try {
			const optionsResponse = await fetch('/api/account/passkeys/options', { method: 'POST' })
			const options = (await optionsResponse.json()) as PublicKeyCredentialCreationOptionsJSON & {
				error?: string
			}
			if (!optionsResponse.ok) {
				setStatus({ kind: 'error', message: options.error ?? 'Could not start passkey setup.' })
				return
			}
			const credential = await startRegistration({ optionsJSON: options })
			const verifyResponse = await fetch('/api/account/passkeys/verify', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					challenge: options.challenge,
					label: defaultDeviceLabel(),
					response: credential,
				}),
			})
			const verified = (await verifyResponse.json()) as { ok?: boolean; error?: string }
			if (!verifyResponse.ok || !verified.ok) {
				setStatus({ kind: 'error', message: verified.error ?? 'Could not save passkey.' })
				return
			}
			setStatus({ kind: 'saved', message: 'Passkey added.' })
			router.refresh()
		} catch (error) {
			if (error instanceof Error && error.name === 'NotAllowedError') {
				setStatus({ kind: 'error', message: 'Passkey setup canceled.' })
			} else if (error instanceof Error && error.name === 'InvalidStateError') {
				setStatus({ kind: 'error', message: 'This device already has a passkey saved.' })
				router.refresh()
			} else {
				setStatus({ kind: 'error', message: 'Could not save passkey.' })
			}
		} finally {
			setBusy(false)
		}
	}

	return (
		<div className="space-y-4">
			{passkeys.length > 0 && (
				<ul className="divide-y divide-line border-y border-line">
					{passkeys.map((passkey) => (
						<li
							key={passkey.id}
							className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3"
						>
							<div className="min-w-0 flex-1">
								<p className="text-sm font-medium">{passkey.label}</p>
								<p className="font-mono text-xs text-muted tabular-nums">
									Added {formatInstant(passkey.createdAt)}
									{passkey.lastUsedAt ? ` · Used ${formatInstant(passkey.lastUsedAt)}` : ''}
								</p>
							</div>
							<form action={removePasskey}>
								<input type="hidden" name="passkeyId" value={passkey.id} />
								<SubmitButton variant="quiet">
									Remove<span className="sr-only"> {passkey.label}</span>
								</SubmitButton>
							</form>
						</li>
					))}
				</ul>
			)}
			<div className="flex flex-wrap items-center gap-3">
				{supported ? (
					<Button type="button" disabled={busy} onClick={handleAddPasskey}>
						{busy ? 'Waiting for passkey…' : 'Add a passkey'}
					</Button>
				) : (
					<p className="text-sm text-muted">
						Passkeys are not available in this browser. Email codes work everywhere.
					</p>
				)}
				<FormStatus status={status.kind} message={status.message} />
			</div>
		</div>
	)
}
