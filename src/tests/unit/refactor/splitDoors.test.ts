/**
 * Split front doors (AB#3494, owner decisions 2026-11-20 night (b) and (c)).
 * A module's public entry files are index.ts(x), server.ts (server-only door) and doors/<topic>.ts(x) (small client-safe
 * doors). Proves: every split door is a pure re-export of one leaf in its own module and exports exactly the leaf's names
 * with the very same values; the list of split doors is the expected one (a new door gets a row here); and no client code
 * reaches the server-only blog loader (walked transitively from every 'use client' file under src).
 */
import { readdirSync } from "node:fs";
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { dirname, join, relative, resolve, sep } from "node:path";

import { describe, expect, it } from "vitest";

import * as marketingServer from "@/modules/b2c/marketing/server";
import * as blog from "@/modules/b2c/marketing/blog";
import * as doorLandingNavbar from "@/modules/b2c/marketing/doors/LandingNavbar";
import * as landingNavbar from "@/modules/b2c/marketing/landing/LandingNavbar";
import * as doorLandingFooter from "@/modules/b2c/marketing/doors/LandingFooter";
import * as landingFooter from "@/modules/b2c/marketing/landing/LandingFooter";
import * as doorUseAuth from "@/modules/foundation/session-ui/doors/useAuth";
import * as useAuth from "@/modules/foundation/session-ui/useAuth";
import * as doorSignUpModal from "@/modules/foundation/session-ui/doors/SignUpModal";
import * as signUpModal from "@/modules/foundation/session-ui/SignUpModal";
import * as doorUseCurrentUserId from "@/modules/foundation/session-ui/doors/useCurrentUserId";
import * as useCurrentUserId from "@/modules/foundation/session-ui/useCurrentUserId";
import * as doorTenantContext from "@/modules/foundation/session-ui/doors/TenantContext";
import * as tenantContext from "@/modules/foundation/session-ui/TenantContext";
import * as doorAuthRedirect from "@/modules/foundation/session/doors/authRedirect";
import * as authRedirect from "@/modules/foundation/session/authRedirect";
import * as doorValidators from "@/modules/foundation/utils/doors/validators";
import * as validators from "@/modules/foundation/utils/validators";
import * as doorJobmatchSession from "@/modules/b2c/jobmatch/doors/jobmatchSession";
import * as jobmatchSession from "@/modules/b2c/jobmatch/jobmatchSession";
import * as doorCodingTypes from "@/modules/assessment-runner/coding/doors/types";
import * as codingTypes from "@/modules/assessment-runner/coding/types";
import * as doorCodingUi from "@/modules/assessment-runner/coding/doors/ui";
import * as codingUi from "@/modules/assessment-runner/coding/ui";
import * as doorCodingConfig from "@/modules/assessment-runner/coding/doors/codingTestConfig";
import * as codingConfig from "@/modules/assessment-runner/coding/config/codingTest";
import * as doorCodingRunApi from "@/modules/assessment-runner/coding/doors/runApi";
import * as codingRunApi from "@/modules/assessment-runner/coding/runApi";
// chatbot redesign: one-leaf doors of b2c/assistant, used by b2c/support-chat and the chatbot page
import * as door_as_flags from "@/modules/b2c/assistant/doors/flags";
import * as leaf_as_flags from "@/modules/b2c/assistant/flags";
import * as door_as_AssistantWidget from "@/modules/b2c/assistant/doors/AssistantWidget";
import * as leaf_as_AssistantWidget from "@/modules/b2c/assistant/AssistantWidget";
import * as door_as_AssistantPage from "@/modules/b2c/assistant/doors/AssistantPage";
import * as leaf_as_AssistantPage from "@/modules/b2c/assistant/AssistantPage";
// chatbot redesign: one-leaf doors of b2c/assistant, used by b2c/support-chat and the chatbot page
import * as door_as_resume from "@/modules/b2c/assistant/doors/resume";
import * as leaf_as_resume from "@/modules/b2c/assistant/resume";
import * as door_as_TicketPanel from "@/modules/b2c/assistant/doors/TicketPanel";
import * as leaf_as_TicketPanel from "@/modules/b2c/assistant/TicketPanel";
import * as door_as_HistoryPanel from "@/modules/b2c/assistant/doors/HistoryPanel";
import * as leaf_as_HistoryPanel from "@/modules/b2c/assistant/HistoryPanel";
import * as door_as_useBackGesture from "@/modules/b2c/assistant/doors/useBackGesture";
import * as leaf_as_useBackGesture from "@/modules/b2c/assistant/useBackGesture";
import * as door_as_Renderers from "@/modules/b2c/assistant/doors/Renderers";
import * as leaf_as_Renderers from "@/modules/b2c/assistant/renderers/Renderers";
import * as door_as_HomeExtras from "@/modules/b2c/assistant/doors/HomeExtras";
import * as leaf_as_HomeExtras from "@/modules/b2c/assistant/HomeExtras";
// AB#3807 API clients to module homes (three new one-leaf doors)
import * as door_rc_parserApi from "@/modules/candidate-features/resume-core/doors/parserApi";
import * as leaf_rc_parserApi from "@/modules/candidate-features/resume-core/parserApi";
import * as door_session_chatbotAuth from "@/modules/foundation/session/doors/chatbotAuth";
import * as leaf_session_chatbotAuth from "@/modules/foundation/session/chatbotAuth";
import * as door_sc_chatbotApi from "@/modules/b2c/support-chat/doors/chatbotApi";
import * as leaf_sc_chatbotApi from "@/modules/b2c/support-chat/chatbotApi";
// AB#3838 jobsApi re-homed from b2c/jobs to candidate-features/resume-core (whole-leaf door)
import * as door_rc_jobsApi from "@/modules/candidate-features/resume-core/doors/jobsApi";
import * as leaf_rc_jobsApi from "@/modules/candidate-features/resume-core/jobsApi";
import doorCodeEditor from "@/modules/assessment-runner/coding/doors/CodeEditor";
import codeEditor from "@/modules/assessment-runner/coding/_components/CodeEditor";
import doorOutputPanel from "@/modules/assessment-runner/coding/doors/OutputPanel";
import outputPanel from "@/modules/assessment-runner/coding/_components/OutputPanel";
import * as doorJdHeading from "@/modules/b2c/cover-letter/doors/jdHeading";
import * as jdHeading from "@/modules/b2c/cover-letter/coverLetterJdHeading";
import * as doorClientErrorKind from "@/modules/foundation/tracing/doors/clientErrorKind";
import * as clientErrorKind from "@/modules/foundation/tracing/clientErrorKind";
import * as doorAiHealthCheck from "@/modules/foundation/utils/doors/aiHealthCheck";
import * as aiHealthCheck from "@/modules/foundation/utils/aiHealthCheck";
import * as doorCn from "@/modules/foundation/utils/doors/cn";
import * as cn from "@/modules/foundation/utils/cn";
import * as doorSanitizeHtml from "@/modules/foundation/utils/doors/sanitizeHtml";
import * as sanitizeHtml from "@/modules/foundation/utils/sanitizeHtml";
import * as doorProfileUserApi from "@/modules/candidate-features/profile/doors/userApi";
import * as profileUserApi from "@/modules/candidate-features/profile/userApi";
import * as doorKitVideo from "@/modules/assessment-runner/kit/doors/VideoRecordingContext";
import * as doorKitAudio from "@/modules/assessment-runner/kit/doors/audioUtils";
import * as kitAudioLeaf from "@/modules/assessment-runner/kit/audioUtils";
import * as kitVideo from "@/modules/assessment-runner/kit/VideoRecordingContext";
import * as doorHttp from "@/modules/foundation/http/doors/http";
import * as http from "@/modules/foundation/http/http";
import * as doorCorrelationId from "@/modules/foundation/tracing/doors/correlationId";
import * as correlationId from "@/modules/foundation/tracing/correlationId";
import * as doorDashboardRefresh from "@/modules/foundation/dashboard-refresh/doors/dashboardRefresh";
import * as dashboardRefresh from "@/modules/foundation/dashboard-refresh/DashboardRefreshContext";
import * as doorTenantStorage from "@/modules/foundation/session/doors/tenantStorage";
import * as tenantStorage from "@/modules/foundation/session/tenantStorage";
import * as doorStudentRecordSlot from "@/modules/candidate-features/profile/doors/studentRecordSlot";
import * as studentRecordSlot from "@/modules/candidate-features/profile/studentRecordSlot";
import * as doorLayoutOptions from "@/modules/candidate-features/resume-core/doors/layoutOptions";
import * as layoutOptions from "@/modules/candidate-features/resume-core/layoutOptions";
import * as doorImageUtils from "@/modules/foundation/utils/doors/imageUtils";
import * as doorIsAuthenticated from "@/modules/foundation/auth/doors/isAuthenticated";
import * as authApiLeaf from "@/modules/foundation/auth/authApi";
import * as imageUtils from "@/modules/foundation/utils/imageUtils";
import * as doorEducationPersistence from "@/modules/candidate-features/profile/doors/educationPersistence";
import * as educationPersistence from "@/modules/candidate-features/profile/educationPersistence";
import * as doorCustomSectionIdentity from "@/modules/candidate-features/resume-builder/doors/customSectionIdentity";
import * as customSectionIdentity from "@/modules/candidate-features/resume-builder/creation/_utils/customSectionIdentity";

import * as door_utils_apiErrorCode from "@/modules/foundation/utils/doors/apiErrorCode";
import * as leaf_utils_apiErrorCode from "@/modules/foundation/utils/apiErrorCode";
import * as door_config_company from "@/modules/foundation/config/doors/company";
import * as leaf_config_company from "@/modules/foundation/config/company";
import * as door_ui_AutoPaginator from "@/modules/foundation/ui/doors/AutoPaginator";
import * as leaf_ui_AutoPaginator from "@/modules/foundation/ui/AutoPaginator";
import * as door_logger_logger from "@/modules/foundation/logger/doors/logger";
import * as leaf_logger_logger from "@/modules/foundation/logger/logger";
import * as door_ui_Switch from "@/modules/foundation/ui/doors/Switch";
import * as leaf_ui_Switch from "@/modules/foundation/ui/Switch";
import * as door_ui_Richtexteditor from "@/modules/foundation/ui/doors/Richtexteditor";
import * as door_utils_setSafeInnerHTML from "@/modules/foundation/utils/doors/setSafeInnerHTML";
import * as leaf_utils_setSafeInnerHTML from "@/modules/foundation/utils/setSafeInnerHTML";
import * as door_rb_useAISuggestions from "@/modules/candidate-features/resume-builder/doors/useAISuggestions";
import * as leaf_rb_useAISuggestions from "@/modules/candidate-features/resume-builder/creation/_hooks/useAISuggestions";
import * as door_rb_AISuggestions from "@/modules/candidate-features/resume-builder/doors/AISuggestions";
import * as door_rb_InlineEditorContext from "@/modules/candidate-features/resume-builder/doors/InlineEditorContext";
import * as leaf_rb_InlineEditorContext from "@/modules/candidate-features/resume-builder/creation/_components/editor/InlineEditorContext";
import leaf_ui_Richtexteditor from "@/modules/foundation/ui/Richtexteditor";
import leaf_rb_AISuggestions from "@/modules/candidate-features/resume-builder/creation/_components/editor/AISuggestions";
import * as door_ui_SafeHTML from "@/modules/foundation/ui/doors/SafeHTML";
import * as leaf_ui_SafeHTML from "@/modules/foundation/ui/SafeHTML";
import * as door_resume_core_resumeApi from "@/modules/candidate-features/resume-core/doors/resumeApi";
import * as leaf_resume_core_resumeApi from "@/modules/candidate-features/resume-core/resumeApi";
import * as door_resume_core_resumeMappers from "@/modules/candidate-features/resume-core/doors/resumeMappers";
import * as leaf_resume_core_resumeMappers from "@/modules/candidate-features/resume-core/resumeMappers";
import * as door_dashboard_insightsApi from "@/modules/b2c/dashboard/doors/insightsApi";
import * as leaf_dashboard_insightsApi from "@/modules/b2c/dashboard/insightsApi";
import * as door_jobs_extensionApi from "@/modules/b2c/jobs/doors/extensionApi";
import * as leaf_jobs_extensionApi from "@/modules/b2c/jobs/extensionApi";
import * as door_kit_useElapsedSeconds from "@/modules/assessment-runner/kit/doors/useElapsedSeconds";
import * as leaf_kit_useElapsedSeconds from "@/modules/assessment-runner/kit/useElapsedSeconds";
import * as door_resume_builder_Template2 from "@/modules/candidate-features/resume-builder/doors/Template2";
import * as leaf_resume_builder_Template2 from "@/modules/candidate-features/resume-builder/templates/Template2";
import * as door_resume_builder_Template3 from "@/modules/candidate-features/resume-builder/doors/Template3";
import * as leaf_resume_builder_Template3 from "@/modules/candidate-features/resume-builder/templates/Template3";
import * as door_resume_builder_Template4 from "@/modules/candidate-features/resume-builder/doors/Template4";
import * as leaf_resume_builder_Template4 from "@/modules/candidate-features/resume-builder/templates/Template4";
import * as door_resume_builder_CatalogueThumbnail from "@/modules/candidate-features/resume-builder/doors/CatalogueThumbnail";
import * as leaf_resume_builder_CatalogueThumbnail from "@/modules/candidate-features/resume-builder/browse-templates/_components/CatalogueThumbnail";
import * as door_resume_builder_templateStyles from "@/modules/candidate-features/resume-builder/doors/templateStyles";
import * as leaf_resume_builder_templateStyles from "@/modules/candidate-features/resume-builder/creation/_utils/templateStyles";
import * as door_resume_builder_typography from "@/modules/candidate-features/resume-builder/doors/typography";
import * as leaf_resume_builder_typography from "@/modules/candidate-features/resume-builder/creation/_utils/typography";
import * as door_resume_builder_domainSectionOrder from "@/modules/candidate-features/resume-builder/doors/domainSectionOrder";
import * as leaf_resume_builder_domainSectionOrder from "@/modules/candidate-features/resume-builder/templates/_utils/domainSectionOrder";
import * as door_resume_builder_careerLevel from "@/modules/candidate-features/resume-builder/doors/careerLevel";
import * as leaf_resume_builder_careerLevel from "@/modules/candidate-features/resume-builder/templates/_utils/careerLevel";
import * as door_resume_builder_scoreSectionRouting from "@/modules/candidate-features/resume-builder/doors/scoreSectionRouting";
import * as leaf_resume_builder_scoreSectionRouting from "@/modules/candidate-features/resume-builder/creation/_utils/scoreSectionRouting";
// AB#3663 finish candidate-features/resume-builder rewire
import * as door_rc_resumeRegion from "@/modules/candidate-features/resume-core/doors/resumeRegion";
import * as leaf_rc_resumeRegion from "@/modules/candidate-features/resume-core/resumeRegion";
import * as door_rc_domainSkills from "@/modules/candidate-features/resume-core/doors/domainSkills";
import * as leaf_rc_domainSkills from "@/modules/candidate-features/resume-core/domainSkills";
import * as door_rc_blankEntries from "@/modules/candidate-features/resume-core/doors/blankEntries";
import * as leaf_rc_blankEntries from "@/modules/candidate-features/resume-core/blankEntries";
// AB#3850 sync 1126b (develop2 #636): resume-builder's ported PreviewPanel takes the download file name through a one-leaf door
import * as door_rc_resumeFileName from "@/modules/candidate-features/resume-core/doors/resumeFileName";
import * as leaf_rc_resumeFileName from "@/modules/candidate-features/resume-core/resumeFileName";
import * as door_rc_formatDateResume from "@/modules/candidate-features/resume-core/doors/formatDateResume";
import * as leaf_rc_formatDateResume from "@/modules/candidate-features/resume-core/formatDateResume";
import * as door_rc_parseWarnings from "@/modules/candidate-features/resume-core/doors/parseWarnings";
import * as leaf_rc_parseWarnings from "@/modules/candidate-features/resume-core/parseWarnings";
import * as door_enh_verifyEnhancedRefresh from "@/modules/candidate-features/enhancer/doors/verifyEnhancedRefresh";
import * as leaf_enh_verifyEnhancedRefresh from "@/modules/candidate-features/enhancer/verifyEnhancedRefresh";
import * as door_enh_appliedFixes from "@/modules/candidate-features/enhancer/doors/appliedFixes";
import * as leaf_enh_appliedFixes from "@/modules/candidate-features/enhancer/appliedFixes";
import * as door_ui_Skeleton from "@/modules/foundation/ui/doors/Skeleton";
import * as leaf_ui_Skeleton from "@/modules/foundation/ui/Skeleton";
import * as door_ui_Button from "@/modules/foundation/ui/doors/Button";
import * as leaf_ui_Button from "@/modules/foundation/ui/Button";
import * as door_rc_TemplatePreviewRenderer from "@/modules/candidate-features/resume-core/doors/TemplatePreviewRenderer";
import leaf_rc_TemplatePreviewRenderer from "@/modules/candidate-features/resume-core/components/templates/TemplatePreviewRenderer";
// AB#3664 finish pass candidate-features/profile (parseWarnings: the AB#3663 import above)
import * as door_ui_Modal from "@/modules/foundation/ui/doors/Modal";
import * as leaf_ui_Modal from "@/modules/foundation/ui/Modal";
import * as door_ui_Tabs from "@/modules/foundation/ui/doors/Tabs";
import * as leaf_ui_Tabs from "@/modules/foundation/ui/Tabs";
import * as door_ui_MultiSelectAutocomplete from "@/modules/foundation/ui/doors/MultiSelectAutocomplete";
import * as leaf_ui_MultiSelectAutocomplete from "@/modules/foundation/ui/MultiSelectAutocomplete";
import * as door_ui_SearchableCombobox from "@/modules/foundation/ui/doors/SearchableCombobox";
import * as leaf_ui_SearchableCombobox from "@/modules/foundation/ui/SearchableCombobox";
import * as door_utils_dateHelpers from "@/modules/foundation/utils/doors/dateHelpers";
import * as leaf_utils_dateHelpers from "@/modules/foundation/utils/dateHelpers";
import * as door_utils_formatDate from "@/modules/foundation/utils/doors/formatDate";
import * as leaf_utils_formatDate from "@/modules/foundation/utils/formatDate";
import * as door_resume_core_resumeParsingApi from "@/modules/candidate-features/resume-core/doors/resumeParsingApi";
import * as leaf_resume_core_resumeParsingApi from "@/modules/candidate-features/resume-core/resumeParsingApi";
// AB#3690 finish pass candidate-features/ats (the moved ats/api/resumeatsapi.ts and ats/_components/TargetRolePrompt.tsx)
import * as door_enh_enhancerApi from "@/modules/candidate-features/enhancer/doors/enhancerApi";
import * as leaf_enh_enhancerApi from "@/modules/candidate-features/enhancer/enhancerApi";
import * as door_enh_aiScanResponse from "@/modules/candidate-features/enhancer/doors/aiScanResponse";
import * as leaf_enh_aiScanResponse from "@/modules/candidate-features/enhancer/aiScanResponse";
import * as door_rc_targetRole from "@/modules/candidate-features/resume-core/doors/targetRole";
import * as leaf_rc_targetRole from "@/modules/candidate-features/resume-core/targetRole";
// AB#3717 finish pass 2 candidate-features/resume-builder (three new one-leaf doors)
import * as door_rc_useCatalogues from "@/modules/candidate-features/resume-core/doors/useCatalogues";
import * as leaf_rc_useCatalogues from "@/modules/candidate-features/resume-core/hooks/useCatalogues";
import * as door_rc_suggestionGenerationApi from "@/modules/candidate-features/resume-core/doors/suggestionGenerationApi";
import * as leaf_rc_suggestionGenerationApi from "@/modules/candidate-features/resume-core/suggestionGenerationApi";
import * as door_ats_TargetRolePrompt from "@/modules/candidate-features/ats/doors/TargetRolePrompt";
import * as leaf_ats_TargetRolePrompt from "@/modules/candidate-features/ats/_components/TargetRolePrompt";
// AB#3804 finish pass 4 candidate-features/resume-builder (the builder Header's internalPath import; the two files moved into enhancer)
import * as door_config_internalPath from "@/modules/foundation/config/doors/internalPath";
import * as leaf_config_internalPath from "@/modules/foundation/config/internalPath";
import * as door_enh_reuseSavedScan from "@/modules/candidate-features/enhancer/doors/reuseSavedScan";
import * as leaf_enh_reuseSavedScan from "@/modules/candidate-features/enhancer/reuseSavedScan";
import * as door_enh_PriorFixesDialog from "@/modules/candidate-features/enhancer/doors/PriorFixesDialog";
import * as leaf_enh_PriorFixesDialog from "@/modules/candidate-features/enhancer/PriorFixesDialog";
// AB#3801 finish b2c/dashboard (five new one-leaf doors)
import * as door_profile_useResumeProfileFill from "@/modules/candidate-features/profile/doors/useResumeProfileFill";
import * as leaf_profile_useResumeProfileFill from "@/modules/candidate-features/profile/useResumeProfileFill";
import * as door_ats_resumeatsapi from "@/modules/candidate-features/ats/doors/resumeatsapi";
import * as leaf_ats_resumeatsapi from "@/modules/candidate-features/ats/api/resumeatsapi";
import * as door_ui_EnterpriseNavIcons from "@/modules/foundation/ui/doors/EnterpriseNavIcons";
import * as leaf_ui_EnterpriseNavIcons from "@/modules/foundation/ui/EnterpriseNavIcons";
import * as door_shell_Footer from "@/modules/foundation/shell/doors/Footer";
import * as leaf_shell_Footer from "@/modules/foundation/shell/Footer";
import * as door_sc_TicketAttachmentLink from "@/modules/b2c/support-chat/doors/TicketAttachmentLink";
import * as leaf_sc_TicketAttachmentLink from "@/modules/b2c/support-chat/components/TicketAttachmentLink";
import * as door_session_resumeNavMemoryReset from "@/modules/foundation/session/doors/resumeNavMemoryReset";
import * as leaf_session_resumeNavMemoryReset from "@/modules/foundation/session/resumeNavMemoryReset";
import * as door_session_accountChange from "@/modules/foundation/session/doors/accountChange";
import * as leaf_session_accountChange from "@/modules/foundation/session/accountChange";
// AB#3806 layout Header + Sidebar -> b2c/app-shell, DashboardContext door (three new one-leaf doors)
import * as door_appshell_Header from "@/modules/b2c/app-shell/doors/Header";
import * as leaf_appshell_Header from "@/modules/b2c/app-shell/components/Header";
import * as door_appshell_Sidebar from "@/modules/b2c/app-shell/doors/Sidebar";
import * as leaf_appshell_Sidebar from "@/modules/b2c/app-shell/components/Sidebar";
import * as door_dashboard_DashboardContext from "@/modules/b2c/dashboard/doors/DashboardContext";
import * as leaf_dashboard_DashboardContext from "@/modules/b2c/dashboard/DashboardContext";
// AB#3825 final rewire pass A (b2c/dashboard, support-chat, admin, app-shell, foundation/session-ui): ten new one-leaf doors + one type door
import * as door_sc_ticketCategories from "@/modules/b2c/support-chat/doors/ticketCategories";
import * as leaf_sc_ticketCategories from "@/modules/b2c/support-chat/ticketCategories";
import * as door_dashboard_dashboardApi from "@/modules/b2c/dashboard/doors/dashboardApi";
import * as leaf_dashboard_dashboardApi from "@/modules/b2c/dashboard/dashboardApi";
import * as door_notif_useNotificationStream from "@/modules/b2c/notifications/doors/useNotificationStream";
import * as leaf_notif_useNotificationStream from "@/modules/b2c/notifications/useNotificationStream";
import * as door_notif_useUnreadNotificationsCount from "@/modules/b2c/notifications/doors/useUnreadNotificationsCount";
import * as leaf_notif_useUnreadNotificationsCount from "@/modules/b2c/notifications/useUnreadNotificationsCount";
import * as door_notif_notificationsApi from "@/modules/b2c/notifications/doors/notificationsApi";
import * as leaf_notif_notificationsApi from "@/modules/b2c/notifications/notificationsApi";
import * as door_notif_notificationRoute from "@/modules/b2c/notifications/doors/notificationRoute";
import * as leaf_notif_notificationRoute from "@/modules/b2c/notifications/notificationRoute";
import * as door_ui_SidebarIcons from "@/modules/foundation/ui/doors/SidebarIcons";
import * as leaf_ui_SidebarIcons from "@/modules/foundation/ui/SidebarIcons";
import * as door_session_authMessages from "@/modules/foundation/session/doors/authMessages";
import * as leaf_session_authMessages from "@/modules/foundation/session/authMessages";
import * as door_session_pendingVerification from "@/modules/foundation/session/doors/pendingVerification";
import * as leaf_session_pendingVerification from "@/modules/foundation/session/pendingVerification";
import * as door_auth_authApi from "@/modules/foundation/auth/doors/authApi";
// AB#3846 final rewire pass B: the resume nav memory door of candidate-features/ats (b2c/dashboard FirstTimeDashboard, b2c/app-shell Sidebar)
import * as door_ats_resumeNavMemory from "@/modules/candidate-features/ats/doors/resumeNavMemory";
import * as leaf_ats_resumeNavMemory from "@/modules/candidate-features/ats/store/resumeNavMemory";

// AB#3802 finish small modules (http, resume-core, app-shell, jobmatch, jobs, recruiter-legacy)
import * as door_tracing_tracing from "@/modules/foundation/tracing/doors/tracing";
import * as leaf_tracing_tracing from "@/modules/foundation/tracing/tracing";
import * as door_ui_SkeletonLoader from "@/modules/foundation/ui/doors/SkeletonLoader";
import * as leaf_ui_SkeletonLoader from "@/modules/foundation/ui/SkeletonLoader";
import * as door_jobs_jobsApi from "@/modules/b2c/jobs/doors/jobsApi";
import * as door_jm_ScoreBreakdown from "@/modules/b2c/jobmatch/doors/ScoreBreakdown";
import * as leaf_jm_ScoreBreakdown from "@/modules/b2c/jobmatch/analysis/ScoreBreakdown";
import * as door_jm_MatchPenalties from "@/modules/b2c/jobmatch/doors/MatchPenalties";
import * as leaf_jm_MatchPenalties from "@/modules/b2c/jobmatch/analysis/MatchPenalties";
import * as door_rc_coverLetterResume from "@/modules/candidate-features/resume-core/doors/coverLetterResume";
import * as leaf_rc_coverLetterResume from "@/modules/candidate-features/resume-core/coverLetterResume";
// AB#3851 resume-builder finish: one-leaf doors for the resume list route file src/app/(resume)/builder/start/list/page.tsx (old bridges' shape).
// Their values are compared through the old-path bridges, not the leaves (a test import of a module's inner file is a W6 boundary finding);
// the move guards (resumeBuilderPart1/2/6Bridges, syncAB3850, the resume-core move guards) prove each bridge hands out its leaf's values.
import * as door_rb_activeTemplateDomain from "@/modules/candidate-features/resume-builder/doors/activeTemplateDomain";
import * as old_rb_activeTemplateDomain from "@/modules/candidate-features/resume-builder/templates/_utils/activeTemplateDomain"; // Stage 5 D1a (AB#3956): the old-path bridge is deleted, the row compares the door with its leaf
import * as door_rb_exportOptions from "@/modules/candidate-features/resume-builder/doors/exportOptions";
import * as old_rb_exportOptions from "@/modules/candidate-features/resume-builder/_lib/exportOptions"; // Stage 5 D2c (AB#3972): the old-path bridge is deleted, the row compares against the leaf
import * as door_rb_enhancedScore from "@/modules/candidate-features/resume-builder/doors/enhancedScore";
import * as old_rb_enhancedScore from "@/modules/candidate-features/resume-builder/creation/_utils/enhancedScore"; // Stage 5 D2b (AB#3971): the old-path bridge is deleted, the row compares against the leaf
import * as door_rb_computePreviewScore from "@/modules/candidate-features/resume-builder/doors/computePreviewScore";
import * as old_rb_computePreviewScore from "@/modules/candidate-features/resume-builder/creation/_lib/computePreviewScore"; // Stage 5 D2b (AB#3971): the old-path bridge is deleted, the row compares against the leaf
import * as door_rb_DownloadModal from "@/modules/candidate-features/resume-builder/doors/DownloadModal";
import * as old_rb_DownloadModal from "@/modules/candidate-features/resume-builder/start/_components/DownloadModal"; // Stage 5 D2c (AB#3972): the old-path bridge is deleted, the row compares against the leaf
import * as door_rb_ResumeCard from "@/modules/candidate-features/resume-builder/doors/ResumeCard";
import * as old_rb_ResumeCard from "@/modules/candidate-features/resume-builder/start/_components/ResumeCard"; // Stage 5 D2c (AB#3972): the old-path bridge is deleted, the row compares against the leaf
import * as door_rb_resumeCompletion from "@/modules/candidate-features/resume-builder/doors/resumeCompletion";
import * as old_rb_resumeCompletion from "@/modules/candidate-features/resume-builder/start/_components/resumeCompletion"; // Stage 5 D2c (AB#3972): the old-path bridge is deleted, the row compares against the leaf
import * as door_rb_ResumeTableRow from "@/modules/candidate-features/resume-builder/doors/ResumeTableRow";
import * as old_rb_ResumeTableRow from "@/modules/candidate-features/resume-builder/start/_components/ResumeTableRow"; // Stage 5 D2c (AB#3972): the old-path bridge is deleted, the row compares against the leaf
import * as door_rb_SortSelect from "@/modules/candidate-features/resume-builder/doors/SortSelect";
import * as old_rb_SortSelect from "@/modules/candidate-features/resume-builder/start/_components/SortSelect"; // Stage 5 D1a (AB#3956): leaf, the old-path bridge is deleted
import * as door_rb_ViewModeSelect from "@/modules/candidate-features/resume-builder/doors/ViewModeSelect";
import * as old_rb_ViewModeSelect from "@/modules/candidate-features/resume-builder/start/_components/ViewModeSelect"; // Stage 5 D1a (AB#3956): leaf, the old-path bridge is deleted
import * as door_rb_enhancedReadQueue from "@/modules/candidate-features/resume-builder/doors/enhancedReadQueue";
import * as old_rb_enhancedReadQueue from "@/modules/candidate-features/resume-builder/start/_components/enhancedReadQueue"; // Stage 5 D2c (AB#3972): the old-path bridge is deleted, the row compares against the leaf
import * as door_rc_primaryResume from "@/modules/candidate-features/resume-core/doors/primaryResume";
import * as old_rc_primaryResume from "@/modules/candidate-features/resume-core/primaryResume"; // Stage 5 D1c (AB#3964): leaf, the old-path bridge is deleted
// AB#3869 frozen credit/payment imports moved into b2c/billing (owner 2026-11-27: files and import paths only): three one-leaf doors, compared
// through the old-path bridges like AB#3851; b2cBillingCreditsMove.test.ts proves each bridge hands out its leaf's very values
// (Stage 5 K-pay-2, AB#4001: the three old-path bridges are deleted, the rows compare against the leaves)
import * as door_billing_quotaApi from "@/modules/b2c/billing/doors/quotaApi";
import * as old_billing_quotaApi from "@/modules/b2c/billing/quotaApi";
import * as door_billing_premiumApi from "@/modules/b2c/billing/doors/premiumApi";
import * as old_billing_premiumApi from "@/modules/b2c/billing/premiumApi";
import * as door_billing_useCreditsBalance from "@/modules/b2c/billing/doors/useCreditsBalance";
import * as old_billing_useCreditsBalance from "@/modules/b2c/billing/useCreditsBalance";
// AB#3893 b2c/app-shell college slots: the registration door for the app layer (one name of the slot leaf, plus its types). The module
// column is the app-shell front door, which publishes the same name from the same leaf (no static test import of the inner leaf)
import * as door_appshell_collegeSlots from "@/modules/b2c/app-shell/doors/collegeSlots";
import * as front_appshell from "@/modules/b2c/app-shell";

// AB#3871 institution leaves -> college/institution + college/seats-renewal; one-leaf doors (old-path bridge in the module column)
// Stage 5 K-inst-2 (AB#3998): 17 of these old-path bridges are deleted; their module column is now the leaf the bridge re-exported, so the
// row compares the door with the leaf (hooks/useInstitutionResource stays a bridge)
import * as door_ab3871_foundation_ui_Typography from "@/modules/foundation/ui/doors/Typography";
import * as leaf_ab3871_foundation_ui_Typography from "@/modules/foundation/ui/Typography";
import * as door_ab3871_foundation_ui_tokens from "@/modules/foundation/ui/doors/tokens";
import * as leaf_ab3871_foundation_ui_tokens from "@/modules/foundation/ui/tokens";
import * as door_ab3871_foundation_ui_Alert from "@/modules/foundation/ui/doors/Alert";
import * as leaf_ab3871_foundation_ui_Alert from "@/modules/foundation/ui/Alert";
import * as door_ab3871_college_app_shell_DataTable from "@/modules/college/app-shell/doors/DataTable";
import * as leaf_ab3871_college_app_shell_DataTable from "@/modules/college/app-shell/_components/DataTable";
import * as door_ab3871_college_app_shell_EmptyState from "@/modules/college/app-shell/doors/EmptyState";
import * as leaf_ab3871_college_app_shell_EmptyState from "@/modules/college/app-shell/_components/EmptyState";
import * as door_ab3871_college_app_shell_Skeletons from "@/modules/college/app-shell/doors/Skeletons";
import * as leaf_ab3871_college_app_shell_Skeletons from "@/modules/college/app-shell/_components/Skeletons";
import * as door_ab3871_college_app_shell_StatCard from "@/modules/college/app-shell/doors/StatCard";
import * as leaf_ab3871_college_app_shell_StatCard from "@/modules/college/app-shell/_components/StatCard";
import * as door_ab3871_college_app_shell_StatusPill from "@/modules/college/app-shell/doors/StatusPill";
import * as leaf_ab3871_college_app_shell_StatusPill from "@/modules/college/app-shell/_components/StatusPill";
import * as door_ab3871_college_app_shell_FormField from "@/modules/college/app-shell/doors/FormField";
import * as leaf_ab3871_college_app_shell_FormField from "@/modules/college/app-shell/_components/FormField";
import * as door_ab3871_college_institution_institutionApi from "@/modules/college/institution/doors/institutionApi";
import * as leaf_ab3871_college_institution_institutionApi from "@/modules/college/institution/api/institutionApi";
import * as door_ab3871_college_institution_types from "@/modules/college/institution/doors/types";
import * as leaf_ab3871_college_institution_types from "@/modules/college/institution/types/institution";
import * as door_ab3871_college_institution_institutionMessages from "@/modules/college/institution/doors/institutionMessages";
import * as leaf_ab3871_college_institution_institutionMessages from "@/modules/college/institution/lib/institutionMessages";
import * as door_ab3871_college_institution_InstitutionContext from "@/modules/college/institution/doors/InstitutionContext";
import * as leaf_ab3871_college_institution_InstitutionContext from "@/modules/college/institution/context/InstitutionContext";
import * as door_ab3871_college_institution_useInstitutionResource from "@/modules/college/institution/doors/useInstitutionResource";
import * as leaf_ab3871_college_institution_useInstitutionResource from "@/hooks/useInstitutionResource";
import * as door_ab3871_college_institution_ErrorNotice from "@/modules/college/institution/doors/ErrorNotice";
import * as leaf_ab3871_college_institution_ErrorNotice from "@/modules/college/institution/_components/ErrorNotice";
import * as door_ab3871_college_institution_RoleGuard from "@/modules/college/institution/doors/RoleGuard";
import * as leaf_ab3871_college_institution_RoleGuard from "@/modules/college/institution/_components/RoleGuard";
import * as door_ab3871_college_institution_useCollegeMembership from "@/modules/college/institution/doors/useCollegeMembership";
import * as leaf_ab3871_college_institution_useCollegeMembership from "@/modules/college/institution/hooks/useCollegeMembership";
import * as door_ab3871_college_institution_collegeFeatures from "@/modules/college/institution/doors/collegeFeatures";
import * as leaf_ab3871_college_institution_collegeFeatures from "@/modules/college/institution/lib/collegeFeatures";
import * as door_ab3871_candidate_features_resume_core_useStructureNames from "@/modules/candidate-features/resume-core/doors/useStructureNames";
import * as leaf_ab3871_candidate_features_resume_core_useStructureNames from "@/modules/candidate-features/resume-core/hooks/useStructureNames";

type Mod = Record<string, unknown>;
const SRC = join(process.cwd(), "src");
const MODULES = join(SRC, "modules");
const rel = (f: string) => relative(process.cwd(), f).split(sep).join("/");

// [door file under src/modules, door module, leaf module, leaf file the door re-exports, client directive expected]
const DOORS: Array<[string, Mod, Mod, string, boolean]> = [
  ["b2c/marketing/server.ts", marketingServer as Mod, blog as Mod, "./blog", false],
  // AB#3807 API clients to module homes: the parserApi door is partial (see PARTIAL_DOORS); the other two have their old bridge's shape
  ["candidate-features/resume-core/doors/parserApi.ts", door_rc_parserApi as Mod, leaf_rc_parserApi as Mod, "../parserApi", false],
  ["foundation/session/doors/chatbotAuth.ts", door_session_chatbotAuth as Mod, leaf_session_chatbotAuth as Mod, "../chatbotAuth", false],
  ["b2c/support-chat/doors/chatbotApi.ts", door_sc_chatbotApi as Mod, leaf_sc_chatbotApi as Mod, "../chatbotApi", false],
  // AB#3838 jobsApi re-homed to resume-core (whole leaf, the old bridge's shape). The b2c/jobs/doors/jobsApi.ts row below is unchanged: its
  // "../jobsApi" is now the AB#3838 bridge, which hands out the very same values (jobsApiHomeBridges.test.ts)
  ["candidate-features/resume-core/doors/jobsApi.ts", door_rc_jobsApi as Mod, leaf_rc_jobsApi as Mod, "../jobsApi", false],
  ["b2c/marketing/doors/LandingNavbar.ts", doorLandingNavbar as Mod, landingNavbar as Mod, "../landing/LandingNavbar", true],
  ["b2c/marketing/doors/LandingFooter.ts", doorLandingFooter as Mod, landingFooter as Mod, "../landing/LandingFooter", false],
  ["foundation/session-ui/doors/useAuth.ts", doorUseAuth as Mod, useAuth as Mod, "../useAuth", false],
  ["foundation/session-ui/doors/SignUpModal.ts", doorSignUpModal as Mod, signUpModal as Mod, "../SignUpModal", true],
  ["foundation/session-ui/doors/useCurrentUserId.ts", doorUseCurrentUserId as Mod, useCurrentUserId as Mod, "../useCurrentUserId", true],
  // AB#3543 marketing legacy imports
  ["foundation/session-ui/doors/TenantContext.ts", doorTenantContext as Mod, tenantContext as Mod, "../TenantContext", true],
  ["foundation/session/doors/authRedirect.ts", doorAuthRedirect as Mod, authRedirect as Mod, "../authRedirect", false],
  ["foundation/utils/doors/validators.ts", doorValidators as Mod, validators as Mod, "../validators", false],
  ["b2c/jobmatch/doors/jobmatchSession.ts", doorJobmatchSession as Mod, jobmatchSession as Mod, "../jobmatchSession", false],
  // AB#3542 assessment-runner/coding doors for the kit (finish assessment-runner/kit)
  ["assessment-runner/coding/doors/types.ts", doorCodingTypes as Mod, codingTypes as Mod, "../types", false],
  ["assessment-runner/coding/doors/ui.ts", doorCodingUi as Mod, codingUi as Mod, "../ui", false],
  // web-finish-kit-practice: coding doors for kit/CodingStep, the two coding-test pages and practice (same shape as the old bridges)
  ["assessment-runner/coding/doors/codingTestConfig.ts", doorCodingConfig as Mod, codingConfig as Mod, "../config/codingTest", false],
  ["assessment-runner/coding/doors/runApi.ts", doorCodingRunApi as Mod, codingRunApi as Mod, "../runApi", false],
  ["assessment-runner/coding/doors/CodeEditor.ts", { default: doorCodeEditor }, { default: codeEditor }, "../_components/CodeEditor", true],
  ["assessment-runner/coding/doors/OutputPanel.ts", { default: doorOutputPanel }, { default: outputPanel }, "../_components/OutputPanel", true],
  // doors that were on develop2-refactor but missing from this list (the test failed on base; listed to match reality)
  ["b2c/cover-letter/doors/jdHeading.ts", doorJdHeading as Mod, jdHeading as Mod, "../coverLetterJdHeading", false],
  ["foundation/tracing/doors/clientErrorKind.ts", doorClientErrorKind as Mod, clientErrorKind as Mod, "../clientErrorKind", false],
  ["foundation/utils/doors/aiHealthCheck.ts", doorAiHealthCheck as Mod, aiHealthCheck as Mod, "../aiHealthCheck", false],
  ["foundation/utils/doors/cn.ts", doorCn as Mod, cn as Mod, "../cn", false],
  // web-finish-kit-practice: doors for practice's cross-module imports
  ["foundation/utils/doors/sanitizeHtml.ts", doorSanitizeHtml as Mod, sanitizeHtml as Mod, "../sanitizeHtml", false],
  ["candidate-features/profile/doors/userApi.ts", doorProfileUserApi as Mod, profileUserApi as Mod, "../userApi", false],
  ["assessment-runner/kit/doors/VideoRecordingContext.ts", doorKitVideo as Mod, kitVideo as Mod, "../VideoRecordingContext", true],
  ["foundation/http/doors/http.ts", doorHttp as Mod, http as Mod, "../http", false],
  ["foundation/tracing/doors/correlationId.ts", doorCorrelationId as Mod, correlationId as Mod, "../correlationId", false],
  // AB#3498 dashboard refresh signal
  ["foundation/dashboard-refresh/doors/dashboardRefresh.ts", doorDashboardRefresh as Mod, dashboardRefresh as Mod, "../DashboardRefreshContext", true],
  // AB#3532 profile college slot
  ["candidate-features/profile/doors/studentRecordSlot.ts", doorStudentRecordSlot as Mod, studentRecordSlot as Mod, "../studentRecordSlot", true],
  // AB#3538 tenant id storage (assessment-runner/coding streamSse)
  ["foundation/session/doors/tenantStorage.ts", doorTenantStorage as Mod, tenantStorage as Mod, "../tenantStorage", false],
  // AB#3568 resume layout options (finish candidate-features/enhancer: its layoutOptions shim)
  ["candidate-features/resume-core/doors/layoutOptions.ts", doorLayoutOptions as Mod, layoutOptions as Mod, "../layoutOptions", false],
  // AB#3639 template image url resolver (finish b2c/marketing)
  ["foundation/utils/doors/imageUtils.ts", doorImageUtils as Mod, imageUtils as Mod, "../imageUtils", false],
  // AB#3656 textToSpeech + getAvailableVoices only (finish foundation/ui + candidate-features/practice): named export, see PARTIAL_DOORS
  ["assessment-runner/kit/doors/audioUtils.ts", doorKitAudio as Mod, kitAudioLeaf as Mod, "../audioUtils", false],
  // AB#3639 isAuthenticated only (finish b2c/marketing, ai-review P2): named export, see PARTIAL_DOORS
  ["foundation/auth/doors/isAuthenticated.ts", doorIsAuthenticated as Mod, authApiLeaf as Mod, "../authApi", false],
  // AB#3644 finish candidate-features/resume-core pass 2 (resumeApi, resumeMappers)
  ["candidate-features/profile/doors/educationPersistence.ts", doorEducationPersistence as Mod, educationPersistence as Mod, "../educationPersistence", false],
  ["candidate-features/resume-builder/doors/customSectionIdentity.ts", doorCustomSectionIdentity as Mod, customSectionIdentity as Mod, "../creation/_utils/customSectionIdentity", false],
  // AB#3642 finish b2c/jobmatch + candidate-features/ats rewire doors
  ["foundation/utils/doors/apiErrorCode.ts", door_utils_apiErrorCode as Mod, leaf_utils_apiErrorCode as Mod, "../apiErrorCode", false],
  ["foundation/config/doors/company.ts", door_config_company as Mod, leaf_config_company as Mod, "../company", false],
  ["foundation/ui/doors/AutoPaginator.ts", door_ui_AutoPaginator as Mod, leaf_ui_AutoPaginator as Mod, "../AutoPaginator", true],
  // AB#ADO finish b2c/admin (safe imports)
  ["foundation/logger/doors/logger.ts", door_logger_logger as Mod, leaf_logger_logger as Mod, "../logger", false],
  ["foundation/ui/doors/Switch.ts", door_ui_Switch as Mod, leaf_ui_Switch as Mod, "../Switch", true],
  ["foundation/ui/doors/SafeHTML.ts", door_ui_SafeHTML as Mod, leaf_ui_SafeHTML as Mod, "../SafeHTML", true],
  ["candidate-features/resume-core/doors/resumeApi.ts", door_resume_core_resumeApi as Mod, leaf_resume_core_resumeApi as Mod, "../resumeApi", false],
  ["candidate-features/resume-core/doors/resumeMappers.ts", door_resume_core_resumeMappers as Mod, leaf_resume_core_resumeMappers as Mod, "../resumeMappers", false],
  ["b2c/dashboard/doors/insightsApi.ts", door_dashboard_insightsApi as Mod, leaf_dashboard_insightsApi as Mod, "../insightsApi", false],
  ["b2c/jobs/doors/extensionApi.ts", door_jobs_extensionApi as Mod, leaf_jobs_extensionApi as Mod, "../extensionApi", false],
  ["assessment-runner/kit/doors/useElapsedSeconds.ts", door_kit_useElapsedSeconds as Mod, leaf_kit_useElapsedSeconds as Mod, "../useElapsedSeconds", false],
  ["candidate-features/resume-builder/doors/Template2.ts", door_resume_builder_Template2 as Mod, leaf_resume_builder_Template2 as Mod, "../templates/Template2", true],
  ["candidate-features/resume-builder/doors/Template3.ts", door_resume_builder_Template3 as Mod, leaf_resume_builder_Template3 as Mod, "../templates/Template3", true],
  ["candidate-features/resume-builder/doors/Template4.ts", door_resume_builder_Template4 as Mod, leaf_resume_builder_Template4 as Mod, "../templates/Template4", true],
  ["candidate-features/resume-builder/doors/CatalogueThumbnail.ts", door_resume_builder_CatalogueThumbnail as Mod, leaf_resume_builder_CatalogueThumbnail as Mod, "../browse-templates/_components/CatalogueThumbnail", true],
  ["candidate-features/resume-builder/doors/templateStyles.ts", door_resume_builder_templateStyles as Mod, leaf_resume_builder_templateStyles as Mod, "../creation/_utils/templateStyles", false],
  ["candidate-features/resume-builder/doors/typography.ts", door_resume_builder_typography as Mod, leaf_resume_builder_typography as Mod, "../creation/_utils/typography", false],
  ["candidate-features/resume-builder/doors/domainSectionOrder.ts", door_resume_builder_domainSectionOrder as Mod, leaf_resume_builder_domainSectionOrder as Mod, "../templates/_utils/domainSectionOrder", false],
  ["candidate-features/resume-builder/doors/careerLevel.ts", door_resume_builder_careerLevel as Mod, leaf_resume_builder_careerLevel as Mod, "../templates/_utils/careerLevel", false],
  ["candidate-features/resume-builder/doors/scoreSectionRouting.ts", door_resume_builder_scoreSectionRouting as Mod, leaf_resume_builder_scoreSectionRouting as Mod, "../creation/_utils/scoreSectionRouting", false],
  // AB#3663 finish candidate-features/resume-builder rewire (named exports only, one line per name; see PARTIAL_DOORS)
  ["candidate-features/resume-core/doors/resumeRegion.ts", door_rc_resumeRegion as Mod, leaf_rc_resumeRegion as Mod, "../resumeRegion", false],
  ["candidate-features/resume-core/doors/domainSkills.ts", door_rc_domainSkills as Mod, leaf_rc_domainSkills as Mod, "../domainSkills", false],
  ["candidate-features/resume-core/doors/blankEntries.ts", door_rc_blankEntries as Mod, leaf_rc_blankEntries as Mod, "../blankEntries", false],
  ["candidate-features/resume-core/doors/resumeFileName.ts", door_rc_resumeFileName as Mod, leaf_rc_resumeFileName as Mod, "../resumeFileName", false],
  ["candidate-features/resume-core/doors/formatDateResume.ts", door_rc_formatDateResume as Mod, leaf_rc_formatDateResume as Mod, "../formatDateResume", false],
  ["candidate-features/resume-core/doors/parseWarnings.ts", door_rc_parseWarnings as Mod, leaf_rc_parseWarnings as Mod, "../parseWarnings", false],
  ["candidate-features/enhancer/doors/verifyEnhancedRefresh.ts", door_enh_verifyEnhancedRefresh as Mod, leaf_enh_verifyEnhancedRefresh as Mod, "../verifyEnhancedRefresh", false],
  ["candidate-features/enhancer/doors/appliedFixes.ts", door_enh_appliedFixes as Mod, leaf_enh_appliedFixes as Mod, "../appliedFixes", false],
  ["foundation/ui/doors/Skeleton.ts", door_ui_Skeleton as Mod, leaf_ui_Skeleton as Mod, "../Skeleton", false],
  ["foundation/ui/doors/Button.ts", door_ui_Button as Mod, leaf_ui_Button as Mod, "../Button", false],
  // the leaf's default export under the name the old bridge src/components/templates uses (same pattern as the CodeEditor row)
  ["candidate-features/resume-core/doors/TemplatePreviewRenderer.ts", door_rc_TemplatePreviewRenderer as Mod,
    { TemplatePreviewRenderer: leaf_rc_TemplatePreviewRenderer }, "../components/templates/TemplatePreviewRenderer", true],
  // AB#3664 finish pass candidate-features/profile (import rewires); its parseWarnings door is the AB#3663 row above (same file)
  ["foundation/ui/doors/Modal.ts", door_ui_Modal as Mod, leaf_ui_Modal as Mod, "../Modal", true],
  ["foundation/ui/doors/Tabs.ts", door_ui_Tabs as Mod, leaf_ui_Tabs as Mod, "../Tabs", true],
  ["foundation/ui/doors/MultiSelectAutocomplete.ts", door_ui_MultiSelectAutocomplete as Mod, leaf_ui_MultiSelectAutocomplete as Mod, "../MultiSelectAutocomplete", true],
  ["foundation/ui/doors/SearchableCombobox.ts", door_ui_SearchableCombobox as Mod, leaf_ui_SearchableCombobox as Mod, "../SearchableCombobox", true],
  ["foundation/utils/doors/dateHelpers.ts", door_utils_dateHelpers as Mod, leaf_utils_dateHelpers as Mod, "../dateHelpers", false],
  ["foundation/utils/doors/formatDate.ts", door_utils_formatDate as Mod, leaf_utils_formatDate as Mod, "../formatDate", false],
  ["candidate-features/resume-core/doors/resumeParsingApi.ts", door_resume_core_resumeParsingApi as Mod, leaf_resume_core_resumeParsingApi as Mod, "../resumeParsingApi", false],
  // AB#3690 finish pass candidate-features/ats: two one-name enhancer doors (see PARTIAL_DOORS) and the re-homed targetRole (whole leaf)
  ["candidate-features/enhancer/doors/enhancerApi.ts", door_enh_enhancerApi as Mod, leaf_enh_enhancerApi as Mod, "../enhancerApi", false],
  ["candidate-features/enhancer/doors/aiScanResponse.ts", door_enh_aiScanResponse as Mod, leaf_enh_aiScanResponse as Mod, "../aiScanResponse", false],
  ["candidate-features/resume-core/doors/targetRole.ts", door_rc_targetRole as Mod, leaf_rc_targetRole as Mod, "../targetRole", false],
  // AB#3717 finish pass 2 candidate-features/resume-builder: one-name doors of one-name leaves (resumeRegion, domainSkills, blankEntries and
  // enhancerApi rows above grew by one name each (enhancerApi again in AB#3797), see PARTIAL_DOORS; apiTypes grew by 4 types, see TYPE_DOORS)
  ["candidate-features/resume-core/doors/useCatalogues.ts", door_rc_useCatalogues as Mod, leaf_rc_useCatalogues as Mod, "../hooks/useCatalogues", false],
  ["candidate-features/resume-core/doors/suggestionGenerationApi.ts", door_rc_suggestionGenerationApi as Mod, leaf_rc_suggestionGenerationApi as Mod,
    "../suggestionGenerationApi", false],
  ["candidate-features/ats/doors/TargetRolePrompt.ts", door_ats_TargetRolePrompt as Mod, leaf_ats_TargetRolePrompt as Mod, "../_components/TargetRolePrompt", true],
  // AB#3800 finish pass 2 candidate-features/profile: Richtexteditor moved to foundation/ui; one-leaf doors for the profile forms
  ["foundation/ui/doors/Richtexteditor.ts", door_ui_Richtexteditor as Mod, { default: leaf_ui_Richtexteditor }, "../Richtexteditor", false],
  ["foundation/utils/doors/setSafeInnerHTML.ts", door_utils_setSafeInnerHTML as Mod, leaf_utils_setSafeInnerHTML as Mod, "../setSafeInnerHTML", false],
  ["candidate-features/resume-builder/doors/useAISuggestions.ts", door_rb_useAISuggestions as Mod, leaf_rb_useAISuggestions as Mod, "../creation/_hooks/useAISuggestions", false],
  ["candidate-features/resume-builder/doors/AISuggestions.ts", door_rb_AISuggestions as Mod, { default: leaf_rb_AISuggestions }, "../creation/_components/editor/AISuggestions", true],
  ["candidate-features/resume-builder/doors/InlineEditorContext.ts", door_rb_InlineEditorContext as Mod, leaf_rb_InlineEditorContext as Mod, "../creation/_components/editor/InlineEditorContext", true],
  // AB#3802 finish small modules: whole-leaf doors, plus SkeletonLoader and MatchPenalties as one-name doors (see PARTIAL_DOORS)
  ["foundation/tracing/doors/tracing.ts", door_tracing_tracing as Mod, leaf_tracing_tracing as Mod, "../tracing", false],
  ["foundation/ui/doors/SkeletonLoader.ts", door_ui_SkeletonLoader as Mod, leaf_ui_SkeletonLoader as Mod, "../SkeletonLoader", true],
  ["b2c/jobs/doors/jobsApi.ts", door_jobs_jobsApi as Mod, leaf_rc_jobsApi as Mod, "../jobsApi", false], // D6b (AB#3995): the b2c/jobs/jobsApi bridge is deleted; the resume-core leaf it re-exported stands in
  ["b2c/jobmatch/doors/ScoreBreakdown.ts", door_jm_ScoreBreakdown as Mod, leaf_jm_ScoreBreakdown as Mod, "../analysis/ScoreBreakdown", true],
  ["b2c/jobmatch/doors/MatchPenalties.ts", door_jm_MatchPenalties as Mod, leaf_jm_MatchPenalties as Mod, "../analysis/MatchPenalties", true],
  ["candidate-features/resume-core/doors/coverLetterResume.ts", door_rc_coverLetterResume as Mod, leaf_rc_coverLetterResume as Mod, "../coverLetterResume", false],
  // AB#3804 finish pass 4 candidate-features/resume-builder: one-leaf doors (internalPath has one export, toSameOriginPath; the two leaves
  // moved into enhancer have one export each)
  ["foundation/config/doors/internalPath.ts", door_config_internalPath as Mod, leaf_config_internalPath as Mod, "../internalPath", false],
  ["candidate-features/enhancer/doors/reuseSavedScan.ts", door_enh_reuseSavedScan as Mod, leaf_enh_reuseSavedScan as Mod, "../reuseSavedScan", false],
  ["candidate-features/enhancer/doors/PriorFixesDialog.ts", door_enh_PriorFixesDialog as Mod, leaf_enh_PriorFixesDialog as Mod, "../PriorFixesDialog", true],
  // AB#3801 finish b2c/dashboard
  ["candidate-features/profile/doors/useResumeProfileFill.ts", door_profile_useResumeProfileFill as Mod, leaf_profile_useResumeProfileFill as Mod, "../useResumeProfileFill", true],
  ["candidate-features/ats/doors/resumeatsapi.ts", door_ats_resumeatsapi as Mod, leaf_ats_resumeatsapi as Mod, "../api/resumeatsapi", false],
  ["foundation/ui/doors/EnterpriseNavIcons.ts", door_ui_EnterpriseNavIcons as Mod, leaf_ui_EnterpriseNavIcons as Mod, "../EnterpriseNavIcons", false],
  ["foundation/shell/doors/Footer.ts", door_shell_Footer as Mod, leaf_shell_Footer as Mod, "../Footer", false],
  ["b2c/support-chat/doors/TicketAttachmentLink.ts", door_sc_TicketAttachmentLink as Mod, leaf_sc_TicketAttachmentLink as Mod, "../components/TicketAttachmentLink", true],
  // AB#3805 web session step 1: the resume nav memory sign-out side (foundation/auth, ats nav memory) and the account-change signal
  ["foundation/session/doors/resumeNavMemoryReset.ts", door_session_resumeNavMemoryReset as Mod, leaf_session_resumeNavMemoryReset as Mod,
    "../resumeNavMemoryReset", false],
  ["foundation/session/doors/accountChange.ts", door_session_accountChange as Mod, leaf_session_accountChange as Mod, "../accountChange", false],
  // AB#3806 layout Header + Sidebar -> b2c/app-shell, DashboardContext door (one context instance: door and old bridge re-export the same leaf)
  ["b2c/app-shell/doors/Header.ts", door_appshell_Header as Mod, leaf_appshell_Header as Mod, "../components/Header", true],
  ["b2c/app-shell/doors/Sidebar.ts", door_appshell_Sidebar as Mod, leaf_appshell_Sidebar as Mod, "../components/Sidebar", true],
  ["b2c/dashboard/doors/DashboardContext.ts", door_dashboard_DashboardContext as Mod, leaf_dashboard_DashboardContext as Mod, "../DashboardContext", true],
  // AB#3825 final rewire pass A: whole-leaf doors in the shape of the old bridge; the auth door is partial (see PARTIAL_DOORS)
  ["b2c/support-chat/doors/ticketCategories.ts", door_sc_ticketCategories as Mod, leaf_sc_ticketCategories as Mod, "../ticketCategories", false],
  ["b2c/dashboard/doors/dashboardApi.ts", door_dashboard_dashboardApi as Mod, leaf_dashboard_dashboardApi as Mod, "../dashboardApi", false],
  ["b2c/notifications/doors/useNotificationStream.ts", door_notif_useNotificationStream as Mod, leaf_notif_useNotificationStream as Mod,
    "../useNotificationStream", false],
  ["b2c/notifications/doors/useUnreadNotificationsCount.ts", door_notif_useUnreadNotificationsCount as Mod, leaf_notif_useUnreadNotificationsCount as Mod,
    "../useUnreadNotificationsCount", false],
  ["b2c/notifications/doors/notificationsApi.ts", door_notif_notificationsApi as Mod, leaf_notif_notificationsApi as Mod, "../notificationsApi", false],
  ["b2c/notifications/doors/notificationRoute.ts", door_notif_notificationRoute as Mod, leaf_notif_notificationRoute as Mod, "../notificationRoute", false],
  ["foundation/ui/doors/SidebarIcons.ts", door_ui_SidebarIcons as Mod, leaf_ui_SidebarIcons as Mod, "../SidebarIcons", true],
  ["foundation/session/doors/authMessages.ts", door_session_authMessages as Mod, leaf_session_authMessages as Mod, "../authMessages", false],
  ["foundation/session/doors/pendingVerification.ts", door_session_pendingVerification as Mod, leaf_session_pendingVerification as Mod,
    "../pendingVerification", false],
  ["foundation/auth/doors/authApi.ts", door_auth_authApi as Mod, authApiLeaf as Mod, "../authApi", false],
  // AB#3846 final rewire pass B: whole-leaf door in the shape of the old bridge src/lib/resumeNavMemory.ts
  ["candidate-features/ats/doors/resumeNavMemory.ts", door_ats_resumeNavMemory as Mod, leaf_ats_resumeNavMemory as Mod, "../store/resumeNavMemory", false],
  // AB#3851 resume-builder finish: one-leaf doors for the resume list route file src/app/(resume)/builder/start/list/page.tsx, each in the shape
  // of the old bridge it replaces there (the client components keep the old bridge's 'use client'); the module column is that old bridge
  // (see the imports), which hands out the leaf's very values
  ["candidate-features/resume-builder/doors/activeTemplateDomain.ts", door_rb_activeTemplateDomain as Mod, old_rb_activeTemplateDomain as Mod, "../templates/_utils/activeTemplateDomain", false],
  ["candidate-features/resume-builder/doors/exportOptions.ts", door_rb_exportOptions as Mod, old_rb_exportOptions as Mod, "../_lib/exportOptions", false],
  ["candidate-features/resume-builder/doors/enhancedScore.ts", door_rb_enhancedScore as Mod, old_rb_enhancedScore as Mod, "../creation/_utils/enhancedScore", false],
  ["candidate-features/resume-builder/doors/computePreviewScore.ts", door_rb_computePreviewScore as Mod, old_rb_computePreviewScore as Mod, "../creation/_lib/computePreviewScore", false],
  ["candidate-features/resume-builder/doors/DownloadModal.ts", door_rb_DownloadModal as Mod, old_rb_DownloadModal as Mod, "../start/_components/DownloadModal", false],
  ["candidate-features/resume-builder/doors/ResumeCard.ts", door_rb_ResumeCard as Mod, old_rb_ResumeCard as Mod, "../start/_components/ResumeCard", true],
  ["candidate-features/resume-builder/doors/resumeCompletion.ts", door_rb_resumeCompletion as Mod, old_rb_resumeCompletion as Mod, "../start/_components/resumeCompletion", false],
  ["candidate-features/resume-builder/doors/ResumeTableRow.ts", door_rb_ResumeTableRow as Mod, old_rb_ResumeTableRow as Mod, "../start/_components/ResumeTableRow", true],
  ["candidate-features/resume-builder/doors/SortSelect.ts", door_rb_SortSelect as Mod, old_rb_SortSelect as Mod, "../start/_components/SortSelect", true],
  ["candidate-features/resume-builder/doors/ViewModeSelect.ts", door_rb_ViewModeSelect as Mod, old_rb_ViewModeSelect as Mod, "../start/_components/ViewModeSelect", true],
  ["candidate-features/resume-builder/doors/enhancedReadQueue.ts", door_rb_enhancedReadQueue as Mod, old_rb_enhancedReadQueue as Mod, "../start/_components/enhancedReadQueue", false],
  ["candidate-features/resume-core/doors/primaryResume.ts", door_rc_primaryResume as Mod, old_rc_primaryResume as Mod, "../primaryResume", false],
  // AB#3871 institution leaves moved to college/institution and college/seats-renewal: whole-leaf doors in the shape of the old bridge;
  // the module column is that old bridge, which hands out the leaf's very values (institutionMoveAB3871.test.ts)
  ["foundation/ui/doors/Typography.ts", door_ab3871_foundation_ui_Typography as Mod, leaf_ab3871_foundation_ui_Typography as Mod, "../Typography", false],
  ["foundation/ui/doors/tokens.ts", door_ab3871_foundation_ui_tokens as Mod, leaf_ab3871_foundation_ui_tokens as Mod, "../tokens", false],
  ["foundation/ui/doors/Alert.ts", door_ab3871_foundation_ui_Alert as Mod, leaf_ab3871_foundation_ui_Alert as Mod, "../Alert", false],
  ["college/app-shell/doors/DataTable.ts", door_ab3871_college_app_shell_DataTable as Mod, leaf_ab3871_college_app_shell_DataTable as Mod, "../_components/DataTable", true],
  ["college/app-shell/doors/EmptyState.ts", door_ab3871_college_app_shell_EmptyState as Mod, leaf_ab3871_college_app_shell_EmptyState as Mod, "../_components/EmptyState", false],
  ["college/app-shell/doors/Skeletons.ts", door_ab3871_college_app_shell_Skeletons as Mod, leaf_ab3871_college_app_shell_Skeletons as Mod, "../_components/Skeletons", false],
  ["college/app-shell/doors/StatCard.ts", door_ab3871_college_app_shell_StatCard as Mod, leaf_ab3871_college_app_shell_StatCard as Mod, "../_components/StatCard", false],
  ["college/app-shell/doors/StatusPill.ts", door_ab3871_college_app_shell_StatusPill as Mod, leaf_ab3871_college_app_shell_StatusPill as Mod, "../_components/StatusPill", true],
  ["college/app-shell/doors/FormField.ts", door_ab3871_college_app_shell_FormField as Mod, leaf_ab3871_college_app_shell_FormField as Mod, "../_components/FormField", true],
  ["college/institution/doors/institutionApi.ts", door_ab3871_college_institution_institutionApi as Mod, leaf_ab3871_college_institution_institutionApi as Mod, "../api/institutionApi", false], // gitleaks:allow (identifier name, not a secret)
  ["college/institution/doors/types.ts", door_ab3871_college_institution_types as Mod, leaf_ab3871_college_institution_types as Mod, "../types/institution", false],
  ["college/institution/doors/institutionMessages.ts", door_ab3871_college_institution_institutionMessages as Mod, leaf_ab3871_college_institution_institutionMessages as Mod, "../lib/institutionMessages", false],
  ["college/institution/doors/InstitutionContext.ts", door_ab3871_college_institution_InstitutionContext as Mod, leaf_ab3871_college_institution_InstitutionContext as Mod, "../context/InstitutionContext", true],
  ["college/institution/doors/useInstitutionResource.ts", door_ab3871_college_institution_useInstitutionResource as Mod, leaf_ab3871_college_institution_useInstitutionResource as Mod, "../hooks/useInstitutionResource", true],
  ["college/institution/doors/ErrorNotice.ts", door_ab3871_college_institution_ErrorNotice as Mod, leaf_ab3871_college_institution_ErrorNotice as Mod, "../_components/ErrorNotice", true],
  ["college/institution/doors/RoleGuard.ts", door_ab3871_college_institution_RoleGuard as Mod, leaf_ab3871_college_institution_RoleGuard as Mod, "../_components/RoleGuard", true],
  ["college/institution/doors/useCollegeMembership.ts", door_ab3871_college_institution_useCollegeMembership as Mod, leaf_ab3871_college_institution_useCollegeMembership as Mod, "../hooks/useCollegeMembership", true],
  ["college/institution/doors/collegeFeatures.ts", door_ab3871_college_institution_collegeFeatures as Mod, leaf_ab3871_college_institution_collegeFeatures as Mod, "../lib/collegeFeatures", false],
  ["candidate-features/resume-core/doors/useStructureNames.ts", door_ab3871_candidate_features_resume_core_useStructureNames as Mod, leaf_ab3871_candidate_features_resume_core_useStructureNames as Mod, "../hooks/useStructureNames", true],
  // AB#3869 b2c/billing: whole-leaf doors in the shape of the old bridges (no 'use client'); the module column is that old bridge
  ["b2c/billing/doors/quotaApi.ts", door_billing_quotaApi as Mod, old_billing_quotaApi as Mod, "../quotaApi", false],
  ["b2c/billing/doors/premiumApi.ts", door_billing_premiumApi as Mod, old_billing_premiumApi as Mod, "../premiumApi", false],
  ["b2c/billing/doors/useCreditsBalance.ts", door_billing_useCreditsBalance as Mod, old_billing_useCreditsBalance as Mod, "../useCreditsBalance", false],
  // AB#3893: the app-shell college slot registration (partial: the slot hooks stay inside the module)
  ["b2c/app-shell/doors/collegeSlots.ts", door_appshell_collegeSlots as Mod, front_appshell as Mod, "../collegeSlots", true],
  // chatbot redesign: b2c/assistant
  ["b2c/assistant/doors/flags.ts", door_as_flags as Mod, leaf_as_flags as Mod, "../flags", false],
  ["b2c/assistant/doors/AssistantWidget.ts", door_as_AssistantWidget as Mod, leaf_as_AssistantWidget as Mod, "../AssistantWidget", true],
  ["b2c/assistant/doors/AssistantPage.ts", door_as_AssistantPage as Mod, leaf_as_AssistantPage as Mod, "../AssistantPage", true],
  // chatbot redesign: b2c/assistant
  ["b2c/assistant/doors/resume.ts", door_as_resume as Mod, leaf_as_resume as Mod, "../resume", false],
  ["b2c/assistant/doors/TicketPanel.ts", door_as_TicketPanel as Mod, leaf_as_TicketPanel as Mod, "../TicketPanel", true],
  ["b2c/assistant/doors/HistoryPanel.ts", door_as_HistoryPanel as Mod, leaf_as_HistoryPanel as Mod, "../HistoryPanel", true],
  ["b2c/assistant/doors/useBackGesture.ts", door_as_useBackGesture as Mod, leaf_as_useBackGesture as Mod, "../useBackGesture", true],
  ["b2c/assistant/doors/Renderers.ts", door_as_Renderers as Mod, leaf_as_Renderers as Mod, "../renderers/Renderers", true],
  ["b2c/assistant/doors/HomeExtras.ts", door_as_HomeExtras as Mod, leaf_as_HomeExtras as Mod, "../HomeExtras", true],
];

// one-name doors of a multi-export leaf: the door must export exactly these names (not the whole leaf)
const PARTIAL_DOORS: Record<string, string[]> = {
  "foundation/auth/doors/isAuthenticated.ts": ["isAuthenticated"],
  // AB#3807: only the names the module importers use (b2c/jobmatch Overview 7 + AnalysisContent 5; ats resumeatsapi and b2c/jobs
  // fixResumeForJob use a subset)
  "candidate-features/resume-core/doors/parserApi.ts": ["downloadResumePdf", "getMatchAnalytics", "getResume", "matchResumeAndJD",
    "matcherDeleteSection", "matcherEnhanceApply", "matcherEnhanceRemove", "matcherUpdateSections", "parseJDFile", "parseJDText", "parseJDUrl",
    "parseResume"],
  "assessment-runner/kit/doors/audioUtils.ts": ["getAvailableVoices", "textToSpeech"],
  // AB#3663 finish candidate-features/resume-builder rewire: only the names resume-builder imports (AB#3717 pass 2 added isResumeRegion,
  // domainSkillKeyForSlug and LIST_SECTION_KEYS for the files part 6 moved into the module)
  "candidate-features/resume-core/doors/resumeRegion.ts":
    ["DEFAULT_RESUME_REGION", "RESUME_REGIONS", "isResumeRegion", "trackRegionSave", "waitForPendingRegionSave", "withRegionPersonalFields"],
  "candidate-features/resume-core/doors/domainSkills.ts": ["DOMAIN_SKILLS", "domainSkillKeyForSlug", "findSkillCategory", "getSkillsForDomain",
    "isMissingBucket", "skillBucketIdKey", "skillCategoryApiName", "skillCategoryApiNames", "skillIdForBucket", "slugifySkillCategory"],
  // AB#3850 sync 1126b: develop2 #636's ResumeContext, sectionPayloadKeys and exportOptions use hasEntryContent
  "candidate-features/resume-core/doors/blankEntries.ts": ["LIST_SECTION_KEYS", "hasEntryContent", "withoutBlankEntries"],
  "candidate-features/resume-core/doors/parseWarnings.ts": ["notifyOcrOutOfTime"],
  "candidate-features/enhancer/doors/appliedFixes.ts": ["countUserAppliedFixes"],
  "foundation/ui/doors/Skeleton.ts": ["Skeleton"],
  "foundation/ui/doors/SkeletonLoader.ts": ["SkeletonLoader"],
  "b2c/jobmatch/doors/MatchPenalties.ts": ["default"],
  "foundation/ui/doors/Button.ts": ["Button"],
  // AB#3690 finish pass candidate-features/ats: only the names the moved resumeatsapi.ts imports (AB#3797 pass 3 added the names the
  // resume-builder editor sections, score tab, preview, upload and context import)
  "candidate-features/enhancer/doors/enhancerApi.ts": ["addSkillToEnhancedResume", "applyFix", "autoSaveEnhancedResume", "deleteFix", "deleteSectionItemFromEnhancedResume", "deleteSkillCategoryFromEnhancedResume", "deleteSkillFromEnhancedResume", "downloadEnhancedResume", "enhanceResume", "getEnhancedResume", "getEnhancementHistory", "getNeedsValue", "parseResumeForEnhancer", "previewEnhancedResumePDFOnly", "renameSkillCategoryInEnhancedResume", "setEnhancedResumeRegion", "updateEnhancedResume"],
  "candidate-features/enhancer/doors/aiScanResponse.ts": ["PROJECTION_KEYS"],
  // AB#3825 final pass A: the four calls the module importers use; signIn / signOut stay off this door (only the @/api/authApi bridge and the
  // AB#3870 sessionAuth door, which wire the session cleanup hooks they run, hand them out); AB#3825 also added getEnhancementHistory to the enhancer door above (b2c/app-shell Sidebar)
  "foundation/auth/doors/authApi.ts": ["getGoogleLoginUrl", "getLinkedInLoginUrl", "refreshAccessToken", "resendVerificationEmail"],
  // AB#3893: only the registration the app layer calls (src/components/layout/*CollegeRegistrations.ts); the Header / Sidebar import the slot
  // hooks relatively
  "b2c/app-shell/doors/collegeSlots.ts": ["registerAppShellCollegeSlots"],
};

// multi-target server-only door (4 re-exports from different leaves, so it is not a one-leaf DOORS row)
const MULTI_TARGET_DOORS = ["foundation/tracing/server.ts"];

// composition-root door (AB#3870): a side-effect import of the session cleanup registrations FIRST, then named re-exports of one leaf, so
// it is not a pure DOORS row; its text, names and values are checked in authSessionDoorAB3870.test.ts
const COMPOSITION_ROOT_DOORS = ["foundation/auth/doors/sessionAuth.ts"];

// type-only doors (AB#3663): only `export type { X } from '<leaf>'` lines, so importers load no code (the leaf is erased at build);
// [door file under src/modules, leaf file the door re-exports]. Their type identity is checked at compile time in the rewire guard
// (finishResumeBuilderRewire.test.ts).
const TYPE_DOORS: Array<[string, string]> = [
  // chatbot redesign: the ticket confirmation card the widget shows
  ["b2c/assistant/doors/types.ts", "../types"],
  ["candidate-features/resume-core/doors/apiTypes.ts", "../types/api.types"],
  // AB#3825 final pass A: the auth form types (session-ui SignUpModal); type identity checked at compile time in finalPassABridges.test.ts
  ["foundation/session/doors/authTypes.ts", "../authTypes"],
  ["candidate-features/resume-builder/doors/resumeContextTypes.ts", "../creation/_context/ResumeContext"],
  ["candidate-features/resume-core/doors/resumeSchemaVersion.ts", "../resumeSchemaVersion"],
  // AB#3829 resume-builder pass 5: the start page types moved out of the route file src/app/(resume)/builder/start/page.tsx, which imports them back
  ["candidate-features/resume-builder/doors/startPageTypes.ts", "../start/startPageTypes"],
  // AB#3851 resume-builder finish: the resume list page type moved out of the route file src/app/(resume)/builder/start/list/page.tsx, which
  // imports it back
  ["candidate-features/resume-builder/doors/listPageTypes.ts", "../start/list/listPageTypes"],
];

// the exact type names each door re-exports through `export type { ... }` lines or inline `type X` items (AB#3717, Codex P3: a door's types
// are pinned like its runtime names, so a door cannot quietly grow); a door that is not listed exports no named type
const TYPE_EXPORTS: Record<string, string[]> = {
  "b2c/assistant/doors/types.ts": ["TicketConfirmation"],
  "assessment-runner/coding/doors/CodeEditor.ts": ["CodeEditorProps"],
  "b2c/support-chat/doors/TicketAttachmentLink.ts": ["TicketAttachmentLinkProps"],
  "candidate-features/enhancer/doors/enhancerApi.ts": ["BlankSlot"],
  "candidate-features/resume-builder/doors/AISuggestions.ts": ["SuggestionSelectionMode"],
  "candidate-features/profile/doors/studentRecordSlot.ts": ["ProfileCollegeRecord", "ProfileStudentRecordState"],
  "candidate-features/resume-builder/doors/startPageTypes.ts": ["Resume", "StartResume"],
  // AB#3851: the list page type door, and the two list controls' types (the old bridges re-exported them beside the default)
  "candidate-features/resume-builder/doors/listPageTypes.ts": ["Resume"],
  "candidate-features/resume-builder/doors/SortSelect.ts": ["SortOption"],
  "candidate-features/resume-builder/doors/ViewModeSelect.ts": ["ViewMode"],
  "candidate-features/resume-builder/doors/resumeContextTypes.ts": ["CategorizedSkills", "CustomCategory", "CustomField", "CustomSection", "ResumeData", "ResumeStyle"],
  "candidate-features/resume-core/doors/resumeSchemaVersion.ts": ["ResumeSchemaVersion"],
  // AB#3851 added EnhancedResumeSummary (the resume list route file)
  "candidate-features/resume-core/doors/apiTypes.ts": ["ATSScore", "ATSSectionDeduction", "ATSSectionScore", "AtsDisplay", "EnhanceResumeResponse",
    "EnhancedResumeSummary", "EnhancedSuggestion"],
  "candidate-features/resume-core/doors/domainSkills.ts": ["SkillCategory", "SkillDomain"],
  "candidate-features/resume-core/doors/resumeRegion.ts": ["ResumeRegion"],
  "candidate-features/resume-core/doors/suggestionGenerationApi.ts": ["AIContentType"],
  "foundation/session-ui/doors/useCurrentUserId.ts": ["UseCurrentUserIdResult"],
  "foundation/ui/doors/Tabs.ts": ["Tab"],
  // AB#3871: the client doors name their leaf's types the way the old bridge did
  "college/app-shell/doors/DataTable.ts": ["Column"],
  "college/app-shell/doors/FormField.ts": ["SelectFieldProps", "SelectOption", "TextFieldProps"],
  "college/institution/doors/InstitutionContext.ts": ["ReadOnlyReason"],
  "college/institution/doors/useInstitutionResource.ts": ["ResourceState"],
  "college/institution/doors/useCollegeMembership.ts": ["StudentCollege"],
  "b2c/app-shell/doors/collegeSlots.ts": ["AppShellCollegeSlots", "ShellStudentCollege", "ShellStudentRecordState"],
  "foundation/session/doors/authTypes.ts": ["ErrorState", "FormType", "LoadingState", "LoginForm", "SignUpForm", "ValidationError"],
};
const typeExports = (text: string): string[] =>
  [...text.matchAll(/\bexport\s+(type\s+)?\{([^}]*)\}\s*from\b/g)].flatMap((m) => m[2].split(",").map((s) => s.trim()).filter(Boolean)
    .filter((s) => !!m[1] || /^type\s/.test(s)).map((s) => (s.replace(/^type\s+/, "").split(/\s+as\s+/).pop() as string).trim())).sort();

const CODE_EXT = /\.[cm]?[jt]sx?$/;
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : CODE_EXT.test(e.name) ? [join(dir, e.name)] : []);
const names = (m: Mod) => Object.keys(m).sort();
const stripComments = (text: string) =>
  text.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m, str) => str ?? " ");

describe("split front doors (AB#3494)", () => {
  it("the split doors under src/modules are exactly the listed ones", () => {
    const found = walk(MODULES)
      .map((f) => relative(MODULES, f).split(sep).join("/"))
      .filter((f) => /^[^/]+\/[^/]+\/(?:server\.[cm]?[jt]sx?|doors\/.+)$/.test(f))
      .sort();
    expect(found).toEqual([...DOORS.map(([f]) => f), ...MULTI_TARGET_DOORS, ...TYPE_DOORS.map(([f]) => f), ...COMPOSITION_ROOT_DOORS].sort());
  });

  it.each(DOORS)("%s is a pure re-export of %s's leaf only", (file, _door, _leaf, target, client) => {
    const text = stripComments(readFileSync(join(MODULES, file), "utf8"));
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const directive = /^['"]use client['"];?$/;
    expect(directive.test(lines[0] ?? "")).toBe(client);
    for (const l of lines.filter((x) => !directive.test(x))) {
      expect(l).toMatch(/^export (?:\*|type \{[^}]*\}|\{[^}]*\}) from ['"]([^'"]+)['"];$/);
      expect(l.match(/from ['"]([^'"]+)['"]/)?.[1]).toBe(target);
    }
  });

  it.each(DOORS)("%s exports exactly the leaf's runtime names with the very same values", (file, door, leaf) => {
    expect(names(door)).toEqual(PARTIAL_DOORS[file] ?? names(leaf).filter((k) => k !== "__esModule"));
    for (const k of names(door)) expect(door[k]).toBe(leaf[k]);
    expect(names(door).length).toBeGreaterThan(0);
  });

  it.each([...DOORS.map(([f]) => f), ...TYPE_DOORS.map(([f]) => f)])("%s re-exports exactly its listed type names", (file) => {
    expect(typeExports(stripComments(readFileSync(join(MODULES, file), "utf8")))).toEqual([...(TYPE_EXPORTS[file] ?? [])].sort());
  });

  it("the type-name scan reads `export type {..}` lines and inline `type X` items, and ignores value names (self-check)", () => {
    expect(typeExports("export type { A, B as C } from '../x';\nexport { d, type E } from '../x';\nexport { f } from '../x';")).toEqual(["A", "C", "E"]);
    expect(Object.keys(TYPE_EXPORTS).every((f) => [...DOORS.map(([d]) => d), ...TYPE_DOORS.map(([d]) => d)].includes(f))).toBe(true);
  });

  it.each(TYPE_DOORS)("%s is a type-only re-export of %s", (file, target) => {
    const text = stripComments(readFileSync(join(MODULES, file), "utf8"));
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    expect(lines.length).toBeGreaterThan(0);
    for (const l of lines) {
      expect(l).toMatch(/^export type \{[^}]*\} from ['"]([^'"]+)['"];$/);
      expect(l.match(/from ['"]([^'"]+)['"]/)?.[1]).toBe(target);
    }
  });

  it("the HTTP door hands out the very same client instance as the old path (default and named)", async () => {
    const oldHttp = (await import("@/modules/foundation/http/http")) as Mod; // the lib/http bridge was deleted in Stage 5 K-pay-2 (AB#4001): the leaf stands in
    expect(doorHttp.default).toBe(oldHttp.default);
    expect(doorHttp.httpClient).toBe(oldHttp.httpClient);
    expect(typeof (doorHttp.httpClient as { get?: unknown }).get).toBe("function");
  });

  it("no 'use client' file under src reaches any module server door or the blog loader (transitive import walk)", () => {
    const files = walk(SRC).filter((f) => !/\.(?:test|spec)\.[cm]?[jt]sx?$/.test(f) && !rel(f).startsWith("src/tests/"));
    const keys = new Set(files.map((f) => f.replace(CODE_EXT, "")));
    const norm = (k: string) => (keys.has(k) ? k : keys.has(join(k, "index")) ? join(k, "index") : k);
    const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)["'`]([^"'`]+)["'`]/g;
    const graph = new Map<string, string[]>();
    const clientRoots: string[] = [];
    for (const f of files) {
      const raw = readFileSync(f, "utf8");
      // type-only imports/exports are erased by the compiler and never load the module (ArticleIllustrations.tsx has
      // `import type { ArticleIllustration } from '@/lib/blog'`), so they are not edges
      // (only the `import type {...} from` / `import type * as X from` / `export type {...} from` forms; never a type
      // declaration such as `export type X = ...`)
      const text = stripComments(raw)
        .replace(/\b(?:import|export)\s+type\s*(?:\{[^}]*\}|\*\s*as\s+\w+|\w+)\s*from\s*["'][^"']+["']/g, " ");
      if (/^\s*['"]use client['"]/.test(text)) clientRoots.push(f.replace(CODE_EXT, ""));
      const deps = [...text.matchAll(SPEC)].map((m) => {
        const s = m[1].replace(CODE_EXT, "");
        if (s.startsWith("@/")) return norm(join(SRC, s.slice(2)));
        if (s.startsWith(".")) return norm(resolve(dirname(f), s));
        return null;
      }).filter((d): d is string => !!d);
      graph.set(f.replace(CODE_EXT, ""), deps);
    }
    // every module's server door (src/modules/<zone>/<module>/server.*) plus the fs-backed blog leaf it publishes
    const serverDoors = files
      .filter((f) => /^[^/]+\/[^/]+\/server\.[cm]?[jt]sx?$/.test(relative(MODULES, f).split(sep).join("/")))
      .map((f) => f.replace(CODE_EXT, ""));
    expect(serverDoors).toContain(join(MODULES, "b2c/marketing/server"));
    const serverOnly = new Set([...serverDoors, join(MODULES, "b2c/marketing/blog")]);
    expect(clientRoots.length).toBeGreaterThan(50);
    const offenders: string[] = [];
    const seen = new Set<string>();
    const stack = [...clientRoots];
    const from = new Map<string, string>(clientRoots.map((r) => [r, r]));
    for (const r of clientRoots) seen.add(r);
    while (stack.length) {
      const k = stack.pop() as string;
      if (serverOnly.has(k)) offenders.push(`${rel(from.get(k) as string)} -> ${rel(k)}`);
      for (const d of graph.get(k) ?? []) {
        if (!seen.has(d)) { seen.add(d); from.set(d, from.get(k) as string); stack.push(d); }
      }
    }
    expect(offenders).toEqual([]);
    // self-check: the walk does reach the client-safe marketing files from client code, including the blog format helpers
    // through the @/lib/blogFormat bridge
    expect(seen.has(join(MODULES, "b2c/marketing/landing/LandingNavbar"))).toBe(true);
    expect(seen.has(join(MODULES, "b2c/marketing/blogFormat"))).toBe(true);
  });
});
