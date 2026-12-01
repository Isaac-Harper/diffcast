import { sql } from '../db'
import type { FeedbackKind, FeedbackSource } from '../product-feedback'

export interface ProductFeedbackInput {
	listenerId: number | null
	source: FeedbackSource
	kind: FeedbackKind
	message: string
	page: string | null
}

export interface ProductFeedbackRow {
	id: number
	listener_id: number | null
	listener_email: string | null
	source: FeedbackSource
	kind: FeedbackKind
	message: string
	page: string | null
	created_at: string
}

export async function addProductFeedback(input: ProductFeedbackInput): Promise<number> {
	const rows = (await sql`
		INSERT INTO product_feedback (listener_id, source, kind, message, page)
		VALUES (${input.listenerId}, ${input.source}, ${input.kind}, ${input.message}, ${input.page})
		RETURNING id
	`) as { id: number }[]
	const row = rows[0]
	if (!row) throw new Error('Product feedback insert returned no row')
	return row.id
}

export async function listProductFeedback(limit: number): Promise<ProductFeedbackRow[]> {
	return (await sql`
		SELECT p.id, p.listener_id, l.email AS listener_email, p.source, p.kind, p.message, p.page,
			p.created_at::text
		FROM product_feedback p LEFT JOIN listeners l ON l.id = p.listener_id
		ORDER BY p.created_at DESC, p.id DESC LIMIT ${limit}
	`) as ProductFeedbackRow[]
}
