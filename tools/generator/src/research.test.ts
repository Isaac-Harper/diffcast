import { describe, expect, it } from 'vitest'
import type { DueListener } from '../../../shared/contract.ts'
import {
	activeResearchTools,
	buildResearchInput,
	fetchWithinBudget,
	RESEARCH_LIMITS,
	searchAfterDate,
} from './research.ts'
import type { ToolBudget } from './research.ts'
import {
	clampToSentence,
	isAggregatorUrl,
	parseResearchNotes,
	reconcileNotes,
} from './research-notes.ts'
import type { NotesWindow, ResearchNotes, Source, StoryNote } from './research-notes.ts'

const DAILY = RESEARCH_LIMITS.daily
const WEEK_AHEAD = RESEARCH_LIMITS.week_ahead

describe('research limits', () => {
	it('spends less on the weekend formats', () => {
		expect(RESEARCH_LIMITS).toEqual({
			daily: { searches: 12, fetches: 15, steps: 32 },
			weekly_recap: { searches: 10, fetches: 12, steps: 26 },
			week_ahead: { searches: 5, fetches: 6, steps: 14 },
		})
	})

	it('states the budget at the top of the research input', () => {
		const listener: DueListener = {
			listenerId: 1,
			date: '2026-11-22',
			format: 'week_ahead',
			since: '2026-11-21',
			timezone: 'UTC',
			minutes: 10,
			stack: [],
			focus: '',
			interests: [],
			recent: [],
			feedback: [],
			workContext: [],
		}
		const input = buildResearchInput(listener, WEEK_AHEAD)
		expect(input.split('\n')[0]).toBe(
			'Tool budget for this week_ahead episode: at most 5 searches and 6 fetches. Plan them before you start.'
		)
		expect(input).toContain('Format: week_ahead')
	})
})

describe('activeResearchTools', () => {
	it('offers both tools under budget', () => {
		expect(activeResearchTools({ searches: 0, fetches: 0 }, DAILY, 0)).toEqual([
			'parallel_search',
			'fetch_page',
		])
	})

	it('drops each tool at its cap and both on the last step', () => {
		expect(activeResearchTools({ searches: DAILY.searches, fetches: 3 }, DAILY, 5)).toEqual([
			'fetch_page',
		])
		expect(activeResearchTools({ searches: 2, fetches: DAILY.fetches }, DAILY, 5)).toEqual([
			'parallel_search',
		])
		expect(activeResearchTools({ searches: 0, fetches: 0 }, DAILY, DAILY.steps - 1)).toEqual([])
	})

	it('applies the week ahead caps', () => {
		expect(activeResearchTools({ searches: 5, fetches: 5 }, WEEK_AHEAD, 3)).toEqual(['fetch_page'])
		expect(activeResearchTools({ searches: 5, fetches: 5 }, DAILY, 3)).toEqual([
			'parallel_search',
			'fetch_page',
		])
		expect(activeResearchTools({ searches: 0, fetches: 0 }, WEEK_AHEAD, 13)).toEqual([])
	})
})

describe('fetchWithinBudget', () => {
	it('records fetched pages, including the redirect source, and stops at the cap', async () => {
		const budget: ToolBudget = { searches: 0, fetches: 0 }
		const fetched: Source[] = []
		const fetcher = async (url: string) => ({
			url: url.replace('http:', 'https:'),
			title: 'Page',
			text: 'text',
			truncated: false,
		})
		await fetchWithinBudget(budget, WEEK_AHEAD, fetched, fetcher, 'http://example.com/a')
		expect(fetched).toEqual([
			{ title: 'Page', url: 'https://example.com/a' },
			{ title: 'Page', url: 'http://example.com/a' },
		])
		budget.fetches = WEEK_AHEAD.fetches
		await expect(
			fetchWithinBudget(budget, WEEK_AHEAD, fetched, fetcher, 'https://example.com/b')
		).rejects.toThrow('fetch limit of 6')
		expect(budget.fetches).toBe(WEEK_AHEAD.fetches)
	})
})

function story(urls: string[], overrides: Partial<StoryNote> = {}): StoryNote {
	return {
		headline: `Story ${urls.join(' ')}`,
		whatHappened: 'Something happened.',
		whyItMatters: 'It matters.',
		dates: '2026-11-15',
		happened: '2026-12-03',
		interests: ['Open source'],
		packages: [],
		kind: 'news' as const,
		challenges: null,
		sources: urls.map((url) => ({ title: 'Source', url })),
		...overrides,
	}
}

const DAILY_WINDOW: NotesWindow = { format: 'daily', start: '2026-12-02' }

describe('reconcileNotes', () => {
	it('keeps only fetched sources and drops stories left without one', () => {
		const notes: ResearchNotes = {
			stories: [
				story(['https://example.com/a#section', 'https://example.com/never']),
				story(['https://example.com/unfetched']),
			],
			quietDay: '',
		}
		const fetched = [{ title: 'A', url: 'https://example.com/a/' }]
		const reconciled = reconcileNotes(notes, fetched, DAILY_WINDOW)
		expect(reconciled.stories).toHaveLength(1)
		expect(reconciled.stories[0]?.sources).toEqual([
			{ title: 'Source', url: 'https://example.com/a#section' },
		])
		expect(reconciled.fetched).toEqual(fetched)
	})

	it('strips aggregator sources and widens week_ahead search window', () => {
		expect(isAggregatorUrl('https://daily.dev/posts/example')).toBe(true)
		expect(isAggregatorUrl('https://news.ycombinator.com/item?id=1')).toBe(true)
		expect(isAggregatorUrl('https://www.reddit.com/r/programming/comments/1')).toBe(true)
		expect(isAggregatorUrl('https://github.blog/security/post')).toBe(false)
		const notes: ResearchNotes = {
			stories: [story(['https://daily.dev/posts/example'])],
			quietDay: '',
		}
		const fetched = [{ title: 'Agg', url: 'https://daily.dev/posts/example' }]
		expect(reconcileNotes(notes, fetched, DAILY_WINDOW).stories).toEqual([])
		expect(searchAfterDate({ date: '2026-11-29', since: '2026-11-28', format: 'week_ahead' })).toBe(
			'2026-10-30'
		)
		expect(searchAfterDate({ date: '2026-11-29', since: '2026-11-28', format: 'daily' })).toBe(
			'2026-11-28'
		)
	})
})

describe('reconcileNotes window guard', () => {
	const url = 'https://example.com/a'
	const fetched = [{ title: 'A', url }]

	function reconcile(overrides: Partial<StoryNote>, window = DAILY_WINDOW) {
		const notes: ResearchNotes = { stories: [story([url], overrides)], quietDay: '' }
		return reconcileNotes(notes, fetched, window).stories
	}

	it('drops a daily news story that happened before the window', () => {
		expect(reconcile({ happened: '2026-11-20' })).toEqual([])
	})

	it('keeps a before-window update story', () => {
		expect(reconcile({ happened: '2026-11-20', kind: 'update' })).toHaveLength(1)
	})

	it('keeps a story from inside the window, including the start day', () => {
		expect(reconcile({ happened: '2026-12-02' })).toHaveLength(1)
		expect(reconcile({ happened: '2026-12-03' })).toHaveLength(1)
	})

	it('keeps a story whose happened is not a date', () => {
		expect(reconcile({ happened: 'last week' })).toHaveLength(1)
		expect(reconcile({ happened: '2026-13-45' })).toHaveLength(1)
	})

	it('does not filter a weekly recap', () => {
		expect(
			reconcile({ happened: '2026-11-20' }, { format: 'weekly_recap', start: '2026-12-02' })
		).toHaveLength(1)
	})
})

describe('parseResearchNotes', () => {
	it('trims over-limit text at a sentence boundary instead of failing the run', () => {
		const longFacts = `${'The release adds faster builds. '.repeat(80)}Tail sentence that will not fit.`
		const notes = parseResearchNotes({
			stories: [
				story(['https://example.com/a'], {
					whatHappened: longFacts,
					dates: `Released December 2, 2026. ${'More context on dates. '.repeat(20)}`,
				}),
			],
			quietDay: '',
		})
		const [parsed] = notes.stories
		expect(parsed?.whatHappened.length).toBeLessThanOrEqual(2000)
		expect(parsed?.whatHappened.endsWith('builds.')).toBe(true)
		expect(parsed?.dates.length).toBeLessThanOrEqual(200)
		expect(parsed?.dates.startsWith('Released December 2, 2026.')).toBe(true)
	})

	it('leaves text within the limits untouched and still rejects a malformed story', () => {
		const ok = parseResearchNotes({ stories: [story(['https://example.com/a'])], quietDay: '' })
		expect(ok.stories[0]?.whatHappened).toBe('Something happened.')
		expect(() =>
			parseResearchNotes({ stories: [{ headline: 'No fields' }], quietDay: '' })
		).toThrow()
	})

	it('cuts mid-text when no sentence ends in the back half of the limit', () => {
		expect(clampToSentence('a'.repeat(300), 200)).toBe('a'.repeat(200))
		expect(clampToSentence('Short.', 200)).toBe('Short.')
	})
})
