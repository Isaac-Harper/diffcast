'use client'

import type { KeyboardEvent, ReactNode } from 'react'
import { useState, useSyncExternalStore } from 'react'

export interface WorkspaceTab {
	id: string
	label: string
	content: ReactNode
}

function subscribeHash(callback: () => void) {
	window.addEventListener('hashchange', callback)
	return () => window.removeEventListener('hashchange', callback)
}

const getHash = () => window.location.hash
const getServerHash = () => ''

function resolveTabFromHash(
	hash: string,
	tabs: readonly WorkspaceTab[],
	episodeTabId?: string
): string | null {
	const clean = hash.replace(/^#/, '')
	if (!clean) return null
	if (episodeTabId && clean.startsWith('episode-')) return episodeTabId
	return tabs.some((tab) => tab.id === clean) ? clean : null
}

export function WorkspaceTabs({
	tabs,
	defaultTab,
	episodeTabId,
	label = 'Sections',
}: {
	tabs: readonly WorkspaceTab[]
	defaultTab?: string
	episodeTabId?: string
	label?: string
}) {
	const fallback = defaultTab ?? tabs[0]?.id ?? ''
	const hash = useSyncExternalStore(subscribeHash, getHash, getServerHash)
	const [manual, setManual] = useState<{ tab: string; seenHash: string } | null>(null)

	const activeId =
		(manual && manual.seenHash === hash
			? manual.tab
			: resolveTabFromHash(hash, tabs, episodeTabId)) ?? fallback

	function selectTab(id: string) {
		setManual({ tab: id, seenHash: hash })
		if (typeof window !== 'undefined') {
			window.history.replaceState(null, '', `#${id}`)
		}
	}

	function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
		if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
		event.preventDefault()
		const nextIndex =
			event.key === 'ArrowRight'
				? (index + 1) % tabs.length
				: (index - 1 + tabs.length) % tabs.length
		const target = tabs[nextIndex]
		if (!target) return
		selectTab(target.id)
		document.getElementById(`tab-${target.id}`)?.focus()
	}

	const activeTab = tabs.find((tab) => tab.id === activeId) ?? tabs[0]
	const mobileCols = tabs.length === 3 ? 'grid-cols-3' : 'grid-cols-4'

	return (
		<div>
			<div
				role="tablist"
				aria-label={label}
				className={`grid ${mobileCols} border-b border-line sm:flex sm:gap-7`}
			>
				{tabs.map((tab, index) => {
					const selected = tab.id === activeTab?.id
					return (
						<button
							key={tab.id}
							id={`tab-${tab.id}`}
							type="button"
							role="tab"
							aria-selected={selected}
							aria-controls={`panel-${tab.id}`}
							tabIndex={selected ? 0 : -1}
							onClick={() => selectTab(tab.id)}
							onKeyDown={(event) => handleKeyDown(event, index)}
							className={`relative flex min-h-11 cursor-pointer items-center justify-center text-sm select-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg sm:justify-start ${
								selected
									? 'font-medium text-fg after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-fg'
									: 'text-muted [@media(hover:hover)]:hover:text-fg'
							}`}
						>
							{tab.label}
						</button>
					)
				})}
			</div>
			{activeTab && (
				<div
					id={`panel-${activeTab.id}`}
					role="tabpanel"
					aria-labelledby={`tab-${activeTab.id}`}
					className="pt-7 sm:pt-8"
				>
					{activeTab.content}
				</div>
			)}
		</div>
	)
}
