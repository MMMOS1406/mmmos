// Who may call each /api/ops action. DENY BY DEFAULT: an action that is not named here is refused, so a new action must be given a caller before it works.
// The router (api/ops.js) reads this first. It does not replace any check that already exists: an action listed under OWN_CHECK still runs its own check.
// 'ceo' = Admin, 'operator' = VA, 'family' = Family. Give a role an action only when a real screen of that role uses it.
const list = (s) => s.trim().split(/\s+/);

// 1. Checked HERE: these had no server-side sign-in check of their own.
const CEO_ONLY = list(`
  business_brain_create business_brain_list business_brain_materialize business_operations_curate_asset business_operations_get business_operations_update_schedule_prefs
  business_operations_update_service_plan cdp_create cdp_get cdp_record_learning cdp_rollback cdp_submit cdp_validate content_planning_generate_demo content_planning_list
  create_pipeline_item create_task department_metrics health_check log_activity nextwave_v2_classify_long_beats nextwave_v2_debug_storyboard
  nextwave_v2_route_runtime_probe nextwave_v2_storyboard_brain operator_recommendations platform_connection_request_ceo_auth platform_connection_update_status
  platform_connection_verify production_deployment_reconcile production_package_review request_revision roadmap_update_phase sm_va_task_generate_package
  sm_video_production_list sm_video_production_poll sm_video_production_reject srv_english_build srv_studio_v2_retitle_job sync_marketing_work_items va_task_get
  va_task_list va_task_queue_generate`);
const CEO_AND_VA = list(`
  list_tasks update_task list_pipeline update_pipeline_stage list_approvals request_approval list_assets create_asset update_asset get_task_detail update_task_execution
  get_suno_execution save_task_asset get_task_approvals add_to_upload_queue update_upload_status save_memory_item create_notification srv_english_regen_caption
  log_performance_manual srv_build_package nextwave_v2_plan_visuals nextwave_v2_get_voice nextwave_v2_ideogram_status nextwave_v2_route_config`);
const ANY_ROLE = list(`
  mark_notification_read`);
// Also checked here although a publishing gate exists: that gate lets unsigned calls through in its log-only ("observe") mode, or while no VA PIN is set.
const CEO_AND_VA_ALSO_GATED = list(`
  approve delete_asset delete_memory_item generate_package nextwave_v2_generate_scene_package nextwave_v2_generate_visual_plan reject save_suno_execution set_yt_thumbnail
  sm_va_task_mark_published sm_video_production_generate srv_farsi_playlists tiktok_check_publish_status tiktok_publish_draft youtube_check_scope youtube_upload_video
  youtube_video_status`);

// 2. OWN_CHECK: the action (or an existing router gate) verifies the session itself. The role is written down for review and compared with real behaviour by the tests.
const OWN_CEO = list(`
  analytics_auto_run analytics_foundation analytics_sync_status auth_set_ceo_pin auth_set_family_pin brain_v2_autonomous_status brain_v2_get_adrs brain_v2_get_agent_runs
  brain_v2_get_decisions brain_v2_get_deployments brain_v2_get_experiments brain_v2_get_health brain_v2_get_knowledge brain_v2_get_learning brain_v2_get_metrics
  brain_v2_get_validations brain_v2_overview brain_v2_rank_task brain_v2_recommend_next brain_v2_record_deploy brain_v2_run_validation brain_v2_safety_gate
  brain_v2_save_adr brain_v2_save_deployment brain_v2_save_experiment brain_v2_save_health brain_v2_save_knowledge brain_v2_save_learning brain_v2_save_learning_from_task
  brain_v2_update_confidence business_operations_register business_operations_update_status cdp_approve cdp_execute cdp_generate_recommendations cdp_list cdp_reject
  ceo_review_queue_list clean_memory connect_start content_planning_review create_notification_table creative_brief_decide creative_brief_list creative_brief_save decision_engine
  engineering_adviser_list engineering_adviser_provision engineering_adviser_revoke engineering_agent_runs_list engineering_artifact_download_link
  engineering_artifacts_index engineering_brain_load engineering_brain_save engineering_brain_seed engineering_task_artifacts engineering_task_ceo_approve
  engineering_task_ceo_authorize_agent engineering_task_ceo_reject engineering_task_ceo_revoke_agent_authorization engineering_task_create
  engineering_task_create_from_decision engineering_task_home_list engineering_task_list engineering_task_review_packet engineering_task_update engineering_worker_list
  engineering_worker_pairing_approve engineering_worker_pairing_list_pending engineering_worker_pairing_reject engineering_worker_provision engineering_worker_revoke
  fin_import_commit fin_import_preview fin_import_status fin_import_verify fin_snapshot_commit fin_snapshot_status finance_snapshot_list finance_snapshot_save
  get_reliability_metrics growth_collect growth_content_refresh growth_decide growth_decision_center growth_improvement_start growth_improvement_update growth_probe
  growth_reach_status growth_reach_sync growth_tags_set nextwave_list_elevenlabs_voices nextwave_narration_synthesize nextwave_v2_build_render
  nextwave_v2_composite_canvas nextwave_v2_composite_fullframe nextwave_v2_composite_long_segment nextwave_v2_composite_white_motion nextwave_v2_composition_proof
  nextwave_v2_concat_long nextwave_v2_generate_long_thumbnail nextwave_v2_generate_thumbnail nextwave_v2_ideogram_clear_uncertain_reservation
  nextwave_v2_ideogram_generate_character_pose nextwave_v2_ideogram_generate_character_reference nextwave_v2_ideogram_generate_object nextwave_v2_ideogram_generate_pose
  nextwave_v2_narration_probe nextwave_v2_prepare_master_narration nextwave_v2_route_chunk nextwave_v2_route_contain nextwave_v2_route_debug_state
  nextwave_v2_route_finish nextwave_v2_route_list_builds nextwave_v2_route_regenerate_hook_illustration nextwave_v2_route_set_enabled nextwave_v2_route_start
  nextwave_v2_route_status nextwave_v2_set_ideogram_key nextwave_v2_set_voice nextwave_v2_slice_narration nextwave_v2_storyboard_brain_semantic nwfp_plan_draft
  nwfp_plan_evaluate nwfp_plan_list nwfp_plan_review nwfp_plan_save nwfp_state_get nwfp_state_update nwfp_status optimization_apply_recs optimization_toggle_auto
  plaid_exchange plaid_link plaid_pull plaid_remove_item platform_connection_sync_health platform_connections_list platform_connections_matrix
  production_deployment_authorize production_release_authorization_create publish_auth_set_mode publish_auth_set_operator_pin publish_auth_status revenue_dashboard
  roadmap_approve_phase roadmap_load seed_memory sm_asset_gap_report sm_content_asset_create sm_content_asset_list sm_content_asset_register sm_content_asset_review
  sm_content_asset_upload_direct sm_content_asset_upload_url sm_music_library_ingest_external srv_studio_v2_pilot_upload strategy_recompute youtube_analytics_pull
  youtube_snapshot_now youtube_sync_performance va_browser_admin`);
const OWN_VA = list(`
  va_browser_request`);   // the VA signed in with the PIN; not a remembered browser, not the CEO
const OWN_CEO_AND_VA = list(`
  creative_brief_active creative_brief_report get_engine_learning get_generation_memory get_performance get_performance_summary get_task_assets get_upload_queue
  growth_report optimization_state publishing_router_resolve save_performance srv_avatar_library_get srv_avatar_update srv_avatar_upload srv_english_pexels_bg
  srv_english_render_status srv_farsi_mix srv_music_cadence srv_studio_v2_mix srv_studio_v2_playlist_sync srv_studio_v2_production_upload srv_studio_v2_va_upload
  strategy_state`);
const OWN_ANY_ROLE = list(`
  get_notifications mark_all_read`);
// 3. Callers without a person: they prove themselves with their own credential inside the action.
const CREDENTIAL = {
  engineering_agent_gateway: 'agent token or worker credential',
  engineering_task_agent_claim: 'agent token',
  engineering_worker_claim_task: 'worker credential',
  engineering_worker_execute_production_release: 'worker credential and CEO release authorization',
  engineering_worker_pairing_complete: 'pairing secret',
  engineering_adviser_get_results: 'adviser credential',
  engineering_adviser_post_followup: 'adviser credential',
  engineering_adviser_submit_task: 'adviser credential',
  engineering_mcp: 'adviser credential',
  engineering_worker_list_authorized_tasks: 'worker credential',
  engineering_worker_read_tasks: 'worker credential',
  engineering_worker_submit_task: 'worker credential',
  growth_collect_scheduled: 'daily job signature',
  va_browser_session: 'protected cookie and device key of the one browser the CEO approved (lib/vaBrowser.mjs)',
  db_proxy: 'own role and table policy (lib/dataProxy.mjs)',
};
// 4. Open on purpose. Each needs a reason.
const OPEN = {
  ceo_login: "sign-in itself (PIN, lockout)",
  operator_login: "sign-in itself (PIN, lockout)",
  family_login: "sign-in itself (PIN, lockout)",
  ceo_check_session: "says only whether the caller's own pass is valid",
  operator_check_session: "says only whether the caller's own pass is valid",
  family_check_session: "says only whether the caller's own pass is valid",
  engineering_oauth_protected_resource: "public discovery document required by the OAuth standard",
  engineering_oauth_metadata: "public discovery document required by the OAuth standard",
  engineering_oauth_register: "OAuth client registration; only ChatGPT redirect addresses accepted",
  engineering_oauth_authorize: "consent page; approving needs the CEO PIN",
  engineering_oauth_token: "exchanges a one-time code (PKCE)",
  engineering_adviser_openapi: "public description of the adviser interface, no data",
  engineering_worker_pairing_request: "a new engineering worker asks to pair; it stays pending until the CEO approves",
};

const T = new Map(); const put = (names, v) => { for (const a of names) { if (T.has(a)) throw new Error('action listed twice: ' + a); T.set(a, Object.freeze(v)); } };
put(CEO_ONLY, { check: 'here', roles: ['ceo'] }); put(CEO_AND_VA, { check: 'here', roles: ['ceo', 'operator'] }); put(ANY_ROLE, { check: 'here', roles: ['ceo', 'operator', 'family'] });
put(CEO_AND_VA_ALSO_GATED, { check: 'here', roles: ['ceo', 'operator'], alsoGated: true });
put(OWN_CEO, { check: 'own', roles: ['ceo'] }); put(OWN_VA, { check: 'own', roles: ['operator'] }); put(OWN_CEO_AND_VA, { check: 'own', roles: ['ceo', 'operator'] }); put(OWN_ANY_ROLE, { check: 'own', roles: ['ceo', 'operator', 'family'] });
for (const [a, why] of Object.entries(CREDENTIAL)) put([a], { check: 'credential', why }); for (const [a, why] of Object.entries(OPEN)) put([a], { check: 'open', why });
export const ACTION_ACCESS = T;
/** One log line for every refused call. Only the action's name from this list, the status and which kinds of pass were sent; never a pass, PIN, address or any text from the caller. */
export function traceRefusals(req, res, name, log = console.warn) {
  const status = res.status; if (typeof status !== 'function') return;
  res.status = function (code) {
    if (code === 401 || code === 403) { const h = (req && req.headers) || {}, src = (req && (req.method === 'POST' ? req.body : req.query)) || {}; const sent = ['ceo', 'operator', 'family'].filter((r) => h['x-mmm-' + r + '-session'] || (typeof src === 'object' && src[r + '_session_token'])); log(`[access] refused ${name} ${code} pass=${sent.join('+') || 'none'}`); }
    return status.apply(this, arguments);
  };
}
/** null = not named = refuse. */
export const accessFor = (action) => (typeof action === 'string' && T.get(action)) || null;
