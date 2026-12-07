// STAGE 4 — API read-action session policy. PURE table. Before this change these actions answered ANYONE on the internet (no session) with company data
// (finance snapshots, CEO decisions, engineering brain, optimisation/strategy state, platform connection details). Each now requires a verified server
// session of one of the listed roles. Keep the lists minimal: add a role only when a real screen for that role needs the action.
export const ACTION_ROLE_POLICY = Object.freeze({
  // CEO-only: Finance, CEO decision queue, engineering/roadmap, platform wiring, setup/maintenance writes
  finance_snapshot_list: ['ceo'], cdp_list: ['ceo'], cdp_generate_recommendations: ['ceo'], decision_engine: ['ceo'], engineering_brain_load: ['ceo'], roadmap_load: ['ceo'],
  analytics_foundation: ['ceo'], analytics_sync_status: ['ceo'], get_reliability_metrics: ['ceo'], revenue_dashboard: ['ceo'], platform_connections_list: ['ceo'], platform_connections_matrix: ['ceo'], platform_connection_sync_health: ['ceo'],
  create_notification_table: ['ceo'], seed_memory: ['ceo'], clean_memory: ['ceo'],
  // CEO + VA: what the production screens read or call
  strategy_state: ['ceo', 'operator'], optimization_state: ['ceo', 'operator'], get_generation_memory: ['ceo', 'operator'], get_performance: ['ceo', 'operator'], save_performance: ['ceo', 'operator'], get_performance_summary: ['ceo', 'operator'],
  get_engine_learning: ['ceo', 'operator'], get_upload_queue: ['ceo', 'operator'], get_task_assets: ['ceo', 'operator'], publishing_router_resolve: ['ceo', 'operator'],
  srv_english_pexels_bg: ['ceo', 'operator'], srv_english_render_status: ['ceo', 'operator'],
  // weekly Long/Short production tasks of the two music businesses, planned and added on the server
  srv_music_cadence: ['ceo', 'operator'],
  // VA Task Center: the CEO manages the tasks; the VA reads only the approved view
  creative_brief_list: ['ceo'], creative_brief_active: ['ceo', 'operator'],
  // CEO Business Decision Center (CEO order 2026-12-06): reading it and deciding are the CEO's alone
  growth_decision_center: ['ceo'], growth_decide: ['ceo'],
  // any signed-in role (the app polls notifications for every user); still closed to anonymous callers
  get_notifications: ['ceo', 'operator', 'family'], mark_all_read: ['ceo', 'operator', 'family'],
});
export const roleAllowed = (action, role) => { const p = ACTION_ROLE_POLICY[action]; return !p || (!!role && p.includes(role)); };
