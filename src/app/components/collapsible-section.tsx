'use client'

import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible'
import type { ReactNode } from 'react'

export function CollapsibleSection({
	trigger,
	triggerId,
	children,
	defaultOpen = false,
}: {
	trigger: ReactNode
	triggerId?: string
	children: ReactNode
	defaultOpen?: boolean
}) {
	return (
		<Collapsible defaultOpen={defaultOpen}>
			<CollapsibleTrigger id={triggerId} data-row="">
				<span>{trigger}</span>
			</CollapsibleTrigger>
			<CollapsiblePanel className="pt-4">{children}</CollapsiblePanel>
		</Collapsible>
	)
}
