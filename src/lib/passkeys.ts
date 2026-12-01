import type { AuthenticatorTransport } from '@simplewebauthn/server'
import { SITE_NAME } from './site'

export const PASSKEY_CHALLENGE_TTL_MS = 5 * 60 * 1000
export const MAX_PASSKEYS_PER_LISTENER = 10

export interface RpConfig {
	rpName: string
	rpID: string
	expectedOrigin: string
}

export function rpConfigFromOrigin(origin: string): RpConfig {
	const parsed = new URL(origin)
	return {
		rpName: SITE_NAME,
		rpID: parsed.hostname,
		expectedOrigin: parsed.origin,
	}
}

export function encodePublicKey(key: Uint8Array): string {
	return Buffer.from(key).toString('base64url')
}

export function decodePublicKey(encoded: string): Uint8Array<ArrayBuffer> {
	const bytes = Buffer.from(encoded, 'base64url')
	return new Uint8Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
}

export function parsePasskeyLabel(value: unknown, userAgent: string | null): string {
	if (typeof value === 'string') {
		const trimmed = value.trim().slice(0, 60)
		if (trimmed) return trimmed
	}
	const ua = (userAgent ?? '').toLowerCase()
	if (ua.includes('iphone')) return 'iPhone'
	if (ua.includes('ipad')) return 'iPad'
	if (ua.includes('macintosh') || ua.includes('mac os')) return 'Mac'
	if (ua.includes('android')) return 'Android'
	if (ua.includes('windows')) return 'Windows'
	return 'Passkey'
}

const VALID_TRANSPORTS = new Set<string>([
	'ble',
	'cable',
	'hybrid',
	'internal',
	'nfc',
	'smart-card',
	'usb',
])

export function cleanTransports(values: readonly string[] | undefined): AuthenticatorTransport[] {
	if (!values) return []
	return values.filter((value): value is AuthenticatorTransport => VALID_TRANSPORTS.has(value))
}
