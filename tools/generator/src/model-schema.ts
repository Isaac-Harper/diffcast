import { jsonSchema } from 'ai'
import type { JSONSchema7, Schema } from 'ai'
import { z } from 'zod'

const BOUND_KEYWORDS = new Set([
	'minLength',
	'maxLength',
	'minItems',
	'maxItems',
	'minimum',
	'maximum',
	'exclusiveMinimum',
	'exclusiveMaximum',
	'pattern',
	'format',
	'$schema',
])

function boundNote(node: object): string | null {
	const notes: string[] = []
	if ('maxLength' in node && typeof node.maxLength === 'number') {
		notes.push(`At most ${node.maxLength} characters.`)
	}
	if ('maxItems' in node && typeof node.maxItems === 'number') {
		notes.push(`At most ${node.maxItems} items.`)
	}
	return notes.length > 0 ? notes.join(' ') : null
}

function withoutBounds(value: unknown): unknown {
	if (Array.isArray(value)) return value.map(withoutBounds)
	if (!value || typeof value !== 'object') return value
	const stripped = Object.fromEntries(
		Object.entries(value)
			.filter(([key]) => !BOUND_KEYWORDS.has(key))
			.map(([key, entry]) => [
				key,
				key === 'properties' ? propertiesWithoutBounds(entry) : withoutBounds(entry),
			])
	)
	const note = boundNote(value)
	if (!note) return stripped
	const description = typeof stripped['description'] === 'string' ? stripped['description'] : ''
	return { ...stripped, description: description ? `${description} ${note}` : note }
}

function propertiesWithoutBounds(properties: unknown): unknown {
	if (!properties || typeof properties !== 'object') return properties
	return Object.fromEntries(
		Object.entries(properties).map(([name, entry]) => [name, withoutBounds(entry)])
	)
}

export function modelFacingSchema(schema: z.ZodType): Schema<unknown> {
	return jsonSchema(withoutBounds(z.toJSONSchema(schema, { io: 'input' })) as JSONSchema7)
}
