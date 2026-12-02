'use client'

import {
	Accordion,
	AccordionHeader,
	AccordionItem,
	AccordionPanel,
	AccordionTrigger,
} from '@ui-sdk/react/accordion'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { useRef } from 'react'
import { trackEvent } from '@/lib/analytics-client'
import { CONTAINER, ROW } from '../components/site-chrome'

const QUESTIONS: { id: string; question: string; answer: ReactNode }[] = [
	{
		id: 'personal',
		question: 'How is it personalized?',
		answer:
			'What you type at signup becomes your interests, each with an optional take for the hosts to test. Every episode covers what changed in them since your last one. Edit them any time from your account, and a connected agent can add what you are working on.',
	},
	{
		id: 'days',
		question: 'Is there an episode every day?',
		answer:
			'Every day you leave on. The first episode arrives within about an hour of signing up, then one by 6 AM on each day you pick. Saturday recaps the week and Sunday looks at the week ahead. After a day off, the next episode covers what you missed.',
	},
	{
		id: 'stack',
		question: 'Do I have to share my stack?',
		answer:
			'No. If you paste a package.json or a list of packages, you get a segment on days one of them changes.',
	},
	{
		id: 'hosts',
		question: 'Are the hosts real people?',
		answer:
			'No. Mara and Theo are synthetic voices reading a script written from the day’s sources. A script can be wrong, so every segment links what it was built from.',
	},
	{
		id: 'apps',
		question: 'Which podcast apps work?',
		answer:
			'Apple Podcasts, Overcast, Pocket Casts, and any app that can follow a private RSS feed URL. Spotify does not support private RSS URLs. You can also play episodes on the web in your account.',
	},
	{
		id: 'agent',
		question: 'Can my coding agent update it?',
		answer: (
			<>
				Yes. Diffcast runs an MCP server. Once connected, your agent can save what you are working
				on and change your interests and days. Project names are never spoken.{' '}
				<Link href="/agents">Setup steps</Link>
			</>
		),
	},
]

export function Faq() {
	const openRef = useRef<Set<string>>(new Set())

	function handleValueChange(next: string[]) {
		for (const id of next) {
			if (!openRef.current.has(id)) {
				trackEvent('faq_opened', { question: id })
			}
		}
		openRef.current = new Set(next)
	}

	return (
		<section id="faq" className="border-t border-line">
			<div className={`${CONTAINER} ${ROW} py-14 sm:py-20`}>
				<h2 className="self-start text-2xl font-semibold tracking-tight lg:sticky lg:top-8">
					Questions
				</h2>
				<Accordion hiddenUntilFound className="-mt-3" onValueChange={handleValueChange}>
					{QUESTIONS.map((item) => (
						<AccordionItem key={item.id} value={item.id}>
							<AccordionHeader>
								<AccordionTrigger>{item.question}</AccordionTrigger>
							</AccordionHeader>
							<AccordionPanel>
								<p className="max-w-[58ch] pb-5 text-pretty">{item.answer}</p>
							</AccordionPanel>
						</AccordionItem>
					))}
				</Accordion>
			</div>
		</section>
	)
}
