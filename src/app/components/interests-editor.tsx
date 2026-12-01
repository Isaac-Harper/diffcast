'use client'

import { Button } from '@ui-sdk/react/button'
import { Field, FieldLabel } from '@ui-sdk/react/field'
import { Input } from '@ui-sdk/react/input'
import { Switch, SwitchThumb } from '@ui-sdk/react/switch'
import { useRef, useState } from 'react'
import {
	INTEREST_FIELDS,
	MAX_INTEREST_NOTE,
	MAX_INTERESTS,
	MAX_TAKE,
	MAX_TOPIC,
} from '@/lib/interests'
import type { InterestRow } from '@/lib/interests'
import { INTERESTS_MARKER } from '@/lib/interests-form'

type EditorRow = { key: number; topic: string; take: string; note: string; active: boolean }

export function InterestsEditor({
	initial,
	compact = false,
}: {
	initial: readonly InterestRow[]
	compact?: boolean
}) {
	const nextKey = useRef(initial.length)
	const [rows, setRows] = useState<EditorRow[]>(() =>
		initial.map((row, index) => ({
			key: index,
			topic: row.topic,
			take: row.take ?? '',
			note: row.note ?? '',
			active: row.active,
		}))
	)
	const [expandedKey, setExpandedKey] = useState<number | null>(null)

	function change(key: number, patch: Partial<EditorRow>) {
		setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)))
	}

	function move(index: number, offset: -1 | 1) {
		setRows((current) => {
			const target = index + offset
			const moved = current[index]
			const swapped = current[target]
			if (!moved || !swapped) return current
			const next = [...current]
			next[index] = swapped
			next[target] = moved
			return next
		})
	}

	function remove(key: number) {
		setRows((current) => current.filter((other) => other.key !== key))
		setExpandedKey((current) => (current === key ? null : current))
	}

	function add() {
		const key = nextKey.current
		nextKey.current += 1
		setRows((current) => [...current, { key, topic: '', take: '', note: '', active: true }])
		if (compact) setExpandedKey(key)
	}

	if (compact) {
		const activeCount = rows.filter((row) => row.active).length
		return (
			<div className="space-y-4">
				<input type="hidden" name={INTERESTS_MARKER} value="1" />
				<div className="flex flex-wrap items-center justify-between gap-3">
					<p className="font-mono text-xs text-muted tabular-nums">
						{rows.length} {rows.length === 1 ? 'topic' : 'topics'} · {activeCount} active
					</p>
					<Button
						type="button"
						data-variant="quiet"
						onClick={add}
						disabled={rows.length >= MAX_INTERESTS}
					>
						Add interest
					</Button>
				</div>
				{rows.length === 0 ? (
					<p className="border-y border-line py-6 text-sm text-muted">
						No interests yet. Add a topic to shape tomorrow&apos;s episode.
					</p>
				) : (
					<ol className="divide-y divide-line border-y border-line">
						{rows.map((row, index) => {
							const name = row.topic.trim() || `Interest ${index + 1}`
							const isExpanded = expandedKey === row.key
							return (
								<li key={row.key}>
									<input type="hidden" name={INTEREST_FIELDS.active} value={String(row.active)} />
									{isExpanded ? (
										<div className="-mx-3 space-y-3 bg-sunken/50 px-3 py-4 sm:-mx-4 sm:px-4">
											<div className="flex items-center justify-between gap-3">
												<label className="flex cursor-pointer items-center gap-2.5 text-xs text-muted select-none">
													<Switch
														checked={row.active}
														onCheckedChange={(active) => change(row.key, { active })}
													>
														<SwitchThumb />
													</Switch>
													<span>{row.active ? 'Active' : 'Paused'}</span>
												</label>
												<Button
													type="button"
													data-variant="quiet"
													onClick={() => setExpandedKey(null)}
												>
													Done
												</Button>
											</div>
											<Field>
												<FieldLabel>Topic</FieldLabel>
												<Input
													name={INTEREST_FIELDS.topic}
													aria-label={`Topic ${index + 1}`}
													placeholder="A team, place, market, tool or company"
													maxLength={MAX_TOPIC}
													autoComplete="off"
													value={row.topic}
													onValueChange={(topic) => change(row.key, { topic })}
													className="font-medium"
												/>
											</Field>
											<div className="grid gap-3 sm:grid-cols-2">
												<Field>
													<FieldLabel>
														Take<span className="sr-only"> on {name}</span>
														<span className="font-normal text-muted"> (optional)</span>
													</FieldLabel>
													<Input
														name={INTEREST_FIELDS.take}
														maxLength={MAX_TAKE}
														autoComplete="off"
														placeholder="Where you stand"
														value={row.take}
														onValueChange={(take) => change(row.key, { take })}
													/>
												</Field>
												<Field>
													<FieldLabel>
														Note<span className="sr-only"> on {name}</span>
														<span className="font-normal text-muted"> (optional)</span>
													</FieldLabel>
													<Input
														name={INTEREST_FIELDS.note}
														maxLength={MAX_INTEREST_NOTE}
														autoComplete="off"
														placeholder="What to focus on or skip"
														value={row.note}
														onValueChange={(note) => change(row.key, { note })}
													/>
												</Field>
											</div>
											<div className="flex flex-wrap items-center gap-1 pt-1">
												<Button
													type="button"
													data-variant="quiet"
													disabled={index === 0}
													onClick={() => move(index, -1)}
												>
													<span>
														Up<span className="sr-only">: move {name}</span>
													</span>
												</Button>
												<Button
													type="button"
													data-variant="quiet"
													disabled={index === rows.length - 1}
													onClick={() => move(index, 1)}
												>
													<span>
														Down<span className="sr-only">: move {name}</span>
													</span>
												</Button>
												<Button
													type="button"
													data-variant="quiet"
													className="ml-auto text-del"
													onClick={() => remove(row.key)}
												>
													<span>
														Remove<span className="sr-only"> {name}</span>
													</span>
												</Button>
											</div>
										</div>
									) : (
										<div className="flex min-h-12 items-center gap-3 py-2.5">
											<input type="hidden" name={INTEREST_FIELDS.topic} value={row.topic} />
											<input type="hidden" name={INTEREST_FIELDS.take} value={row.take} />
											<input type="hidden" name={INTEREST_FIELDS.note} value={row.note} />
											<label className="shrink-0">
												<Switch
													checked={row.active}
													onCheckedChange={(active) => change(row.key, { active })}
												>
													<SwitchThumb />
												</Switch>
												<span className="sr-only">Include {name}</span>
											</label>
											<button
												type="button"
												onClick={() => setExpandedKey(row.key)}
												aria-expanded={false}
												className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 py-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
											>
												<span className="min-w-0 flex-1">
													<span
														className={`block truncate text-sm font-medium ${
															row.active ? 'text-fg' : 'text-muted line-through'
														}`}
													>
														{row.topic.trim() || 'Untitled topic'}
													</span>
													{row.take.trim() && (
														<span className="block truncate text-xs text-muted">{row.take}</span>
													)}
												</span>
												<span className="shrink-0 font-mono text-xs text-muted">Edit</span>
											</button>
										</div>
									)}
								</li>
							)
						})}
					</ol>
				)}
				<p className="text-xs leading-5 text-pretty text-muted">
					Ordered by priority. Tap a topic to edit your take, notes, or order, then save.
				</p>
			</div>
		)
	}

	return (
		<div className="space-y-3">
			<input type="hidden" name={INTERESTS_MARKER} value="1" />
			<p className="max-w-[62ch] text-sm leading-6 text-pretty text-muted">
				Most important first. A take is where you stand; the hosts will sometimes argue the other
				side. A note is anything else, such as what to skip.
			</p>
			{rows.length === 0 && <p className="text-sm text-muted">No interests yet.</p>}
			<ol className="space-y-3">
				{rows.map((row, index) => {
					const name = row.topic.trim() || `interest ${index + 1}`
					return (
						<li
							key={row.key}
							className="space-y-3 rounded-card border border-line bg-surface p-3 sm:p-4"
						>
							<input type="hidden" name={INTEREST_FIELDS.active} value={String(row.active)} />
							<div className="flex flex-wrap items-center gap-x-3 gap-y-2">
								<label className="shrink-0">
									<Switch
										checked={row.active}
										onCheckedChange={(active) => change(row.key, { active })}
									>
										<SwitchThumb />
									</Switch>
									<span className="sr-only">Include {name}</span>
								</label>
								<Input
									name={INTEREST_FIELDS.topic}
									aria-label={`Topic ${index + 1}`}
									placeholder="A team, place, market, tool or company"
									maxLength={MAX_TOPIC}
									autoComplete="off"
									value={row.topic}
									onValueChange={(topic) => change(row.key, { topic })}
									className={`min-w-40 flex-1 font-medium ${row.active ? '' : 'text-muted line-through'}`}
								/>
								<div className="flex gap-1">
									<Button
										data-variant="quiet"
										disabled={index === 0}
										onClick={() => move(index, -1)}
									>
										<span>
											Up<span className="sr-only">: move {name}</span>
										</span>
									</Button>
									<Button
										data-variant="quiet"
										disabled={index === rows.length - 1}
										onClick={() => move(index, 1)}
									>
										<span>
											Down<span className="sr-only">: move {name}</span>
										</span>
									</Button>
									<Button data-variant="quiet" onClick={() => remove(row.key)}>
										<span>
											Remove <span className="sr-only">{name}</span>
										</span>
									</Button>
								</div>
							</div>
							<div className="grid gap-3 sm:grid-cols-2">
								<Field>
									<FieldLabel>
										Take<span className="sr-only"> on {name}</span>
										<span className="font-normal text-muted"> (optional)</span>
									</FieldLabel>
									<Input
										name={INTEREST_FIELDS.take}
										maxLength={MAX_TAKE}
										autoComplete="off"
										value={row.take}
										onValueChange={(take) => change(row.key, { take })}
									/>
								</Field>
								<Field>
									<FieldLabel>
										Note<span className="sr-only"> on {name}</span>
										<span className="font-normal text-muted"> (optional)</span>
									</FieldLabel>
									<Input
										name={INTEREST_FIELDS.note}
										maxLength={MAX_INTEREST_NOTE}
										autoComplete="off"
										value={row.note}
										onValueChange={(note) => change(row.key, { note })}
									/>
								</Field>
							</div>
						</li>
					)
				})}
			</ol>
			<Button onClick={add} disabled={rows.length >= MAX_INTERESTS}>
				Add an interest
			</Button>
		</div>
	)
}
