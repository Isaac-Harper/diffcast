import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { modelFacingSchema } from './model-schema.ts'

function jsonSchemaOf(schema: z.ZodType): Record<string, unknown> {
	return modelFacingSchema(schema).jsonSchema as Record<string, unknown>
}

describe('modelFacingSchema bounds', () => {
	it('appends the string limit to an existing description and strips maxLength', () => {
		const result = jsonSchemaOf(
			z.object({ dates: z.string().max(200).describe('When it happened') })
		)
		expect(result).toMatchObject({
			properties: {
				dates: { type: 'string', description: 'When it happened At most 200 characters.' },
			},
		})
		expect(JSON.stringify(result)).not.toContain('maxLength')
	})

	it('creates a description on a string with none', () => {
		const result = jsonSchemaOf(z.object({ note: z.string().max(40) }))
		expect(result).toMatchObject({
			properties: { note: { description: 'At most 40 characters.' } },
		})
	})

	it('appends the item limit to an array and strips maxItems', () => {
		const result = jsonSchemaOf(
			z.object({
				tags: z.array(z.string()).max(10),
				packages: z.array(z.string()).max(20).describe('Stack packages'),
			})
		)
		expect(result).toMatchObject({
			properties: {
				tags: { description: 'At most 10 items.' },
				packages: { description: 'Stack packages At most 20 items.' },
			},
		})
		expect(JSON.stringify(result)).not.toContain('maxItems')
	})

	it('leaves nodes without limits alone', () => {
		const result = jsonSchemaOf(z.object({ name: z.string().describe('A name') }))
		expect(result).toMatchObject({ properties: { name: { description: 'A name' } } })
	})
})
