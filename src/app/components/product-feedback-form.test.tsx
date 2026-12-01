// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { describe, expect, test, vi } from 'vitest'
import { ProductFeedbackForm } from './product-feedback-form'

const sendFeedback = vi.fn(async () => ({ status: 'saved' as const, message: 'Thanks, sent.' }))

const agent = createAgent()

function isChecked(radio: HTMLElement): boolean {
	return radio.getAttribute('aria-checked') === 'true' || (radio as HTMLInputElement).checked
}

describe('ProductFeedbackForm', () => {
	test('an agent can find and fill every control', async () => {
		render(<ProductFeedbackForm action={sendFeedback} hidden={{ token: 'abc' }} />)

		const components = agent
			.snapshot()
			.filter((entry) => !entry.offPage && entry.component !== 'more')
		for (const entry of components) {
			expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
		}
		const labels = components.map((entry) => entry.label)
		for (const label of ['Kind of feedback', 'Message']) {
			expect(labels, `${label} is missing from the snapshot`).toContain(label)
		}

		let result: Awaited<ReturnType<typeof agent.act>> | undefined
		await act(async () => {
			result = await agent.act({
				steps: [
					{ ref: 'Kind of feedback', action: 'setValue', args: ['bug'] },
					{ ref: 'Message', action: 'setValue', args: ['The player stalls'] },
				],
			})
		})
		expect(result?.ok, result?.error?.message).toBe(true)
		expect(isChecked(screen.getByRole('radio', { name: 'Bug' }))).toBe(true)
		expect(screen.getByLabelText<HTMLTextAreaElement>('Message').value).toBe('The player stalls')
		expect((document.querySelector('input[name="token"]') as HTMLInputElement).value).toBe('abc')
	})
})
