'use client'

import { Tabs, TabsIndicator, TabsList, TabsPanel, TabsTab } from '@ui-sdk/react/tabs'
import type { ReactNode } from 'react'
import { useState, useSyncExternalStore } from 'react'
import { trackEvent } from '@/lib/analytics-client'
import type { ListenerSurface } from '@/lib/analytics-schema'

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
	surface,
	label = 'Sections',
}: {
	tabs: readonly WorkspaceTab[]
	defaultTab?: string
	episodeTabId?: string
	surface?: ListenerSurface
	label?: string
}) {
	const fallback = defaultTab ?? tabs[0]?.id ?? ''
	const hash = useSyncExternalStore(subscribeHash, getHash, getServerHash)
	const [manual, setManual] = useState<{ tab: string; seenHash: string } | null>(null)

	const activeId =
		(manual && manual.seenHash === hash
			? manual.tab
			: resolveTabFromHash(hash, tabs, episodeTabId)) ?? fallback

	function handleChange(next: string | null) {
		if (!next) return
		if (surface && next !== activeId) {
			trackEvent('workspace_tab_changed', { surface, tab: next })
		}
		setManual({ tab: next, seenHash: hash })
		if (typeof window !== 'undefined') {
			window.history.replaceState(null, '', `#${next}`)
		}
	}

	const mobileCols = tabs.length === 3 ? 'grid-cols-3' : 'grid-cols-4'

	return (
		<Tabs value={activeId} onValueChange={handleChange}>
			<TabsList aria-label={label} className={`grid ${mobileCols} sm:flex sm:gap-7`}>
				{tabs.map((tab) => (
					<TabsTab key={tab.id} value={tab.id} className="sm:justify-start">
						{tab.label}
					</TabsTab>
				))}
				<TabsIndicator />
			</TabsList>
			{tabs.map((tab) => (
				<TabsPanel key={tab.id} value={tab.id} className="pt-7 sm:pt-8">
					{tab.content}
				</TabsPanel>
			))}
		</Tabs>
	)
}
