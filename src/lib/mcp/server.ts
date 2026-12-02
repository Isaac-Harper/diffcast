import type { CallToolResult, McpServer, ServerContext } from '@modelcontextprotocol/server'
import { trackServerEvent } from '../analytics-server'
import { diffcastAuth } from '../oauth/verify-access'
import { isServed } from '../served'
import { getListener } from '../store/listeners'
import {
	addInterestInput,
	clearContextInput,
	listEpisodesInput,
	noInput,
	pushContextInput,
	removeInterestInput,
	sendFeedbackInput,
	setDaysInput,
	setInterestsInput,
} from './rules'
import {
	addInterest,
	clearContext,
	getInterests,
	getLatestEpisode,
	getSchedule,
	listContext,
	listEpisodes,
	pushContext,
	removeInterest,
	sendFeedback,
	setDays,
	setInterests,
	ToolRefusal,
} from './tools'
import type { ToolOutput } from './tools'

function refusal(message: string): CallToolResult {
	return { isError: true, content: [{ type: 'text', text: message }] }
}

async function run(
	toolName: string,
	ctx: ServerContext,
	tool: (listenerId: number) => Promise<ToolOutput>
): Promise<CallToolResult> {
	const { listenerId } = diffcastAuth(ctx.http?.authInfo)
	const listener = await getListener(listenerId)
	if (!listener || !isServed(listener)) {
		await trackServerEvent('mcp_tool_called', { tool: toolName, ok: false })
		return refusal('This Diffcast subscription is not active, so the agent connection is paused.')
	}
	try {
		const output = await tool(listenerId)
		await trackServerEvent('mcp_tool_called', { tool: toolName, ok: true })
		return { content: [{ type: 'text', text: output.summary }], structuredContent: output.data }
	} catch (error) {
		if (error instanceof ToolRefusal) {
			await trackServerEvent('mcp_tool_called', { tool: toolName, ok: false })
			return refusal(error.message)
		}
		throw error
	}
}

const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const
const WRITES = { readOnlyHint: false, destructiveHint: false, openWorldHint: false } as const

export function registerDiffcastTools(server: McpServer, origin: string): void {
	server.registerTool(
		'push_context',
		{
			title: 'Push work context',
			description:
				'Tell Diffcast what the developer is working on this week so tomorrow’s episode leans into it. Send the project alias, its packages and the technical topics. Project names and summaries are never spoken. Upserts by project; entries expire after 30 days. Limited to 60 calls a day.',
			inputSchema: pushContextInput,
			annotations: WRITES,
		},
		(input, ctx) => run('push_context', ctx, (listenerId) => pushContext(listenerId, input))
	)
	server.registerTool(
		'list_context',
		{
			title: 'List work context',
			description: 'List the work context Diffcast holds for this listener, newest first.',
			inputSchema: noInput,
			annotations: READ_ONLY,
		},
		(_input, ctx) => run('list_context', ctx, (listenerId) => listContext(listenerId))
	)
	server.registerTool(
		'clear_context',
		{
			title: 'Clear work context',
			description: 'Delete the saved work context for one project, or all of it.',
			inputSchema: clearContextInput,
			annotations: { ...WRITES, destructiveHint: true },
		},
		(input, ctx) => run('clear_context', ctx, (listenerId) => clearContext(listenerId, input))
	)
	server.registerTool(
		'get_interests',
		{
			title: 'Get interests',
			description:
				'Read the listener’s interests in priority order, each with an optional take and note. An interest can be any topic they follow, tech or not.',
			inputSchema: noInput,
			annotations: READ_ONLY,
		},
		(_input, ctx) => run('get_interests', ctx, (listenerId) => getInterests(listenerId))
	)
	server.registerTool(
		'set_interests',
		{
			title: 'Replace interests',
			description:
				'Replace the whole interest list, most important first. An interest can be any topic: a technology, a sports team, a city, a market, a field of science. A take is where the listener stands; a note is anything else the hosts should know. Keep at least one.',
			inputSchema: setInterestsInput,
			annotations: { ...WRITES, destructiveHint: true },
		},
		(input, ctx) => run('set_interests', ctx, (listenerId) => setInterests(listenerId, input))
	)
	server.registerTool(
		'add_interest',
		{
			title: 'Add an interest',
			description:
				'Add one interest at the end of the list. It can be any topic: a technology, a sports team, a city, a market, a field of science.',
			inputSchema: addInterestInput,
			annotations: WRITES,
		},
		(input, ctx) => run('add_interest', ctx, (listenerId) => addInterest(listenerId, input))
	)
	server.registerTool(
		'remove_interest',
		{
			title: 'Remove an interest',
			description: 'Remove one interest by its topic. At least one interest must remain.',
			inputSchema: removeInterestInput,
			annotations: { ...WRITES, destructiveHint: true },
		},
		(input, ctx) => run('remove_interest', ctx, (listenerId) => removeInterest(listenerId, input))
	)
	server.registerTool(
		'get_schedule',
		{
			title: 'Get schedule',
			description: 'Read which days episodes arrive, the format of each day and the time zone.',
			inputSchema: noInput,
			annotations: READ_ONLY,
		},
		(_input, ctx) => run('get_schedule', ctx, (listenerId) => getSchedule(listenerId))
	)
	server.registerTool(
		'set_days',
		{
			title: 'Set episode days',
			description:
				'Choose the days episodes arrive. Weekdays are daily news, Saturday a weekly recap, Sunday the week ahead.',
			inputSchema: setDaysInput,
			annotations: WRITES,
		},
		(input, ctx) => run('set_days', ctx, (listenerId) => setDays(listenerId, input))
	)
	server.registerTool(
		'get_latest_episode',
		{
			title: 'Get the latest episode',
			description:
				'Read the newest episode: title, summary, format, segments with their sources, duration and a link to the account page.',
			inputSchema: noInput,
			annotations: READ_ONLY,
		},
		(_input, ctx) =>
			run('get_latest_episode', ctx, (listenerId) => getLatestEpisode(listenerId, origin))
	)
	server.registerTool(
		'list_episodes',
		{
			title: 'List episodes',
			description: 'Read recent episodes, newest first (up to 14).',
			inputSchema: listEpisodesInput,
			annotations: READ_ONLY,
		},
		(input, ctx) =>
			run('list_episodes', ctx, (listenerId) => listEpisodes(listenerId, input, origin))
	)
	server.registerTool(
		'send_feedback',
		{
			title: 'Send feedback',
			description:
				'Send feedback about Diffcast to the people who run it: a bug, an idea or anything else. Use it when the listener asks, or when an episode was clearly wrong. To rate one episode, add its episode_date (from list_episodes) and useful up or down; the message then also reaches the next episode. Limited to 10 an hour.',
			inputSchema: sendFeedbackInput,
			annotations: WRITES,
		},
		(input, ctx) =>
			run('send_feedback', ctx, async (listenerId) => {
				const output = await sendFeedback(listenerId, input)
				await trackServerEvent('product_feedback_sent', { surface: 'agent', kind: input.kind })
				return output
			})
	)
}
