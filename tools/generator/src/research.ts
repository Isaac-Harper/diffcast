import { createGateway, generateText, isStepCount, Output, tool } from 'ai'
import type { ModelMessage, ToolSet } from 'ai'
import { z } from 'zod'
import type { DueListener, EpisodeFormat } from '../../../shared/contract.ts'
import { addDays, buildBrief, windowStart } from './brief.ts'
import { roundUsd, sumCostUsd } from './gateway-cost.ts'
import { fetchPage } from './fetch-page.ts'
import type { FetchedPage } from './fetch-page.ts'
import { log } from './log.ts'
import { modelFacingSchema } from './model-schema.ts'
import { formatCachedTopicsSection, readCachedTopics, writeCachedTopics } from './research-cache.ts'
import type { TopicCacheEntry } from './research-cache.ts'
import { parseResearchNotes, reconcileNotes, researchNotesSchema } from './research-notes.ts'
import type { SavedResearchNotes, Source } from './research-notes.ts'

export type ResearchLimits = { searches: number; fetches: number; steps: number }

export const RESEARCH_LIMITS: Record<EpisodeFormat, ResearchLimits> = {
	daily: { searches: 12, fetches: 15, steps: 32 },
	weekly_recap: { searches: 10, fetches: 12, steps: 26 },
	week_ahead: { searches: 5, fetches: 6, steps: 14 },
}
const RESEARCH_TIMEOUT_MS = 15 * 60 * 1000
const FETCH_FOLLOW_UP =
	'You wrote the notes without fetching a single page, so every story would be dropped. Fetch the primary source of each story you want to keep with fetch_page, then write the notes again.'

export type Gateway = ReturnType<typeof createGateway>

export type ResearchRecord = {
	model: string
	inputTokens: number
	outputTokens: number
	costUsd: number
	webSearches: number
	webFetches: number
	researchSeconds: number
}

export type ResearchResult = { notes: SavedResearchNotes; record: ResearchRecord }

export type Researcher = { research(listener: DueListener): Promise<ResearchResult> }

export type ResearchSettings = {
	gateway: Gateway
	model: string
	instructions: string
	cacheDirectory?: string
}

export type PageFetcher = (url: string) => Promise<FetchedPage>

export type ToolBudget = { searches: number; fetches: number }

export function activeResearchTools(
	budget: ToolBudget,
	limits: ResearchLimits,
	stepNumber: number
): ('parallel_search' | 'fetch_page')[] {
	if (stepNumber >= limits.steps - 1) return []
	const active: ('parallel_search' | 'fetch_page')[] = []
	if (budget.searches < limits.searches) active.push('parallel_search')
	if (budget.fetches < limits.fetches) active.push('fetch_page')
	return active
}

export async function fetchWithinBudget(
	budget: ToolBudget,
	limits: ResearchLimits,
	fetched: Source[],
	fetcher: PageFetcher,
	url: string
): Promise<FetchedPage> {
	if (budget.fetches >= limits.fetches) {
		throw new Error(`fetch limit of ${limits.fetches} reached; write the notes from what you have`)
	}
	budget.fetches++
	const page = await fetcher(url)
	const title = page.title.slice(0, 300)
	fetched.push({ title, url: page.url })
	if (page.url !== url) fetched.push({ title, url })
	return page
}

function createFetchPageTool(
	budget: ToolBudget,
	limits: ResearchLimits,
	fetched: Source[],
	fetcher: PageFetcher
) {
	return tool({
		description: `Fetch one web page and return its readable text, cut to about 6000 characters. Read a source with this before relying on it. At most ${limits.fetches} fetches per episode.`,
		inputSchema: z.object({ url: z.string().describe('The http or https url to read') }),
		execute: ({ url }) => fetchWithinBudget(budget, limits, fetched, fetcher, url),
	})
}

function countSearches(toolCalls: { toolName: string }[]): number {
	return toolCalls.filter((call) => call.toolName === 'parallel_search').length
}

export function buildResearchInput(
	listener: DueListener,
	limits: ResearchLimits,
	cachedEntries: readonly TopicCacheEntry[] = []
): string {
	const sections = [
		`Tool budget for this ${listener.format} episode: at most ${limits.searches} searches and ${limits.fetches} fetches. Plan them before you start.`,
		'',
		buildBrief(listener),
	]
	const cachedSection = formatCachedTopicsSection(cachedEntries)
	if (cachedSection) sections.push('', cachedSection)
	return sections.join('\n')
}

export const WEEK_AHEAD_SEARCH_DAYS = 30

export function searchAfterDate(listener: Pick<DueListener, 'date' | 'since' | 'format'>): string {
	if (listener.format === 'week_ahead') return addDays(listener.date, -WEEK_AHEAD_SEARCH_DAYS)
	return windowStart(listener)
}

export function createResearcher(
	settings: ResearchSettings,
	fetcher: PageFetcher = fetchPage
): Researcher {
	return {
		async research(listener) {
			const started = Date.now()
			const budget: ToolBudget = { searches: 0, fetches: 0 }
			const limits = RESEARCH_LIMITS[listener.format]
			const cached =
				settings.cacheDirectory && listener.format === 'daily'
					? await readCachedTopics(
							settings.cacheDirectory,
							listener.date,
							listener.interests.map((interest) => interest.topic)
						)
					: { entries: [], sources: [] }
			const fetched: Source[] = [...cached.sources]
			if (cached.entries.length > 0) {
				log(
					`listener ${listener.listenerId}: loaded ${cached.entries.length} cached topic(s) (${cached.sources.length} verified source(s))`
				)
			}
			const tools = {
				parallel_search: settings.gateway.tools.parallelSearch({
					maxResults: 8,
					excerpts: { maxCharsPerResult: 1200 },
					sourcePolicy: { afterDate: searchAfterDate(listener) },
				}),
				fetch_page: createFetchPageTool(budget, limits, fetched, fetcher),
			} satisfies ToolSet
			log(
				`listener ${listener.listenerId}: researching ${listener.format} with ${settings.model} (at most ${limits.searches} searches, ${limits.fetches} fetches)`
			)
			const abortSignal = AbortSignal.timeout(RESEARCH_TIMEOUT_MS)
			const runLoop = (messages: ModelMessage[], stepsUsed: number) =>
				generateText({
					model: settings.gateway(settings.model),
					instructions: settings.instructions,
					messages,
					tools,
					output: Output.object({ schema: modelFacingSchema(researchNotesSchema) }),
					stopWhen: isStepCount(limits.steps - stepsUsed),
					prepareStep: ({ stepNumber }) => ({
						activeTools: activeResearchTools(budget, limits, stepsUsed + stepNumber),
					}),
					onStepEnd: (step) => {
						budget.searches += countSearches(step.toolCalls)
					},
					abortSignal,
				})
			const opening: ModelMessage[] = [
				{ role: 'user', content: buildResearchInput(listener, limits, cached.entries) },
			]
			const first = await runLoop(opening, 0)
			let result = first
			const results = [first]
			if (budget.fetches === 0 && first.steps.length < limits.steps - 1) {
				log(
					`listener ${listener.listenerId}: research ended without fetching a page, asking for the sources`
				)
				result = await runLoop(
					[...opening, ...first.response.messages, { role: 'user', content: FETCH_FOLLOW_UP }],
					first.steps.length
				)
				results.push(result)
			}
			const steps = results.flatMap((each) => each.steps)
			const notes = reconcileNotes(parseResearchNotes(result.output), fetched, {
				format: listener.format,
				start: windowStart(listener),
			})
			if (settings.cacheDirectory && listener.format === 'daily') {
				await writeCachedTopics(settings.cacheDirectory, listener, notes).catch((error: unknown) =>
					log(
						`warning: topic cache write failed: ${error instanceof Error ? error.message : String(error)}`
					)
				)
			}
			const record: ResearchRecord = {
				model: settings.model,
				inputTokens: results.reduce((sum, each) => sum + (each.totalUsage.inputTokens ?? 0), 0),
				outputTokens: results.reduce((sum, each) => sum + (each.totalUsage.outputTokens ?? 0), 0),
				costUsd: roundUsd(sumCostUsd(steps.map((step) => step.providerMetadata))),
				webSearches: budget.searches,
				webFetches: budget.fetches,
				researchSeconds: (Date.now() - started) / 1000,
			}
			log(
				`listener ${listener.listenerId}: research found ${notes.stories.length} stories (${record.webSearches} searches, ${record.webFetches} fetches, $${record.costUsd})`
			)
			return { notes, record }
		},
	}
}
