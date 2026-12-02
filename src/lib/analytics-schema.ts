export type PlaybackSurface = 'sample' | 'account' | 'listener_page'
export type ListenerSurface = 'account' | 'listener_page'
export type AgentSetupSurface = 'agents' | 'account'
export type PlaybackMilestone = 25 | 50 | 75 | 100
export type AgentClientId = 'claude-code' | 'cursor' | 'claude'

export interface AnalyticsEventMap {
	cta_clicked: { location: 'header' | 'hero' | 'closing' | 'footer'; target: string }
	faq_opened: { question: string }
	checkout_canceled: Record<string, never>

	signup_started: {
		days_count: number
		has_interests: boolean
		has_stack: boolean
		returning_customer: boolean
	}
	signup_blocked: { reason: 'validation' | 'existing_subscriber' | 'rate_limited' }
	checkout_started: { returning_customer: boolean }
	subscription_paid: { returning_customer: boolean; days_count: number; has_stack: boolean }
	subscription_canceled: { source: 'account' }
	subscription_ended: Record<string, never>
	billing_portal_opened: Record<string, never>

	welcome_links_revealed: Record<string, never>
	feed_link_reissued: { revoked_old: boolean }
	feed_url_copied: {
		surface: 'welcome' | ListenerSurface
		link_type: 'feed' | 'episodes_page'
	}

	signin_requested: { source: 'signin_page' | 'listener_page' }
	signin_completed: { method: 'otp' | 'magic_link' | 'passkey' }
	passkey_added: { device: string }
	passkey_removed: Record<string, never>
	signed_out: { scope: 'session' | 'everywhere' }

	episode_played: { surface: PlaybackSurface }
	episode_milestone: { surface: PlaybackSurface; milestone: PlaybackMilestone }
	player_speed_changed: { surface: PlaybackSurface; speed: number }
	player_chapter_selected: { surface: PlaybackSurface; kind: string }
	player_scrubbed: { surface: PlaybackSurface; method: 'loupe' | 'slider' | 'skip' }
	episode_source_clicked: { surface: PlaybackSurface; host: string }
	episode_switched: { surface: ListenerSurface; method: 'older' | 'newer' | 'picker' }

	workspace_tab_changed: { surface: ListenerSurface; tab: string }
	interests_saved: { surface: ListenerSurface; count: number; active_count: number }
	days_saved: { surface: ListenerSurface; count: number }
	profile_saved: { has_stack: boolean; has_focus: boolean }
	episode_feedback_saved: {
		surface: ListenerSurface
		listened: string
		useful: string
		has_note: boolean
	}
	product_feedback_sent: { surface: ListenerSurface | 'agent'; kind: string }

	agent_client_selected: { surface: AgentSetupSurface; client: AgentClientId }
	agent_setup_copied: { surface: AgentSetupSurface; client: AgentClientId }
	agent_authorized: { decision: 'allow' | 'deny' }
	agent_disconnected: Record<string, never>
	mcp_tool_called: { tool: string; ok: boolean }
}

export type AnalyticsEventName = keyof AnalyticsEventMap

export type EventArgs<K extends AnalyticsEventName> =
	Record<string, never> extends AnalyticsEventMap[K] ? [] : [properties: AnalyticsEventMap[K]]

export function sourceHost(url: string): string | null {
	try {
		const host = new URL(url).hostname.replace(/^www\./, '')
		return host || null
	} catch {
		return null
	}
}
