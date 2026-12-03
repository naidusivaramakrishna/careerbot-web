/**
 * Static path words of the careerbot-api routes that the web's /api/* rewrite proxies (AB#4247).
 * proxyErrorLog.ts keeps a path segment in a log line ONLY when it is in this set; anything else
 * (ids, names, slugs, e-mails, numbers, user-typed text) is logged as :id. A route word missing
 * here only makes a log line less specific, never leaks.
 *
 * Generated from careerbot-api develop2 (2a0eb418): every static segment ([a-z][a-z0-9_.-]*) of the
 * path strings in @router.<method>("...") decorators and prefix="..." arguments under app/, plus
 * api, v1, v2 and the /assets/templates/previews rewrite. Refresh it the same way when the API adds
 * a route family; proxyErrorLog.test.ts pins the words the staging incident paths need.
 *
 * Kept as one whitespace-separated block (not an array literal) so secret scanners do not read
 * "api", "token" or "password" next to the following word as a key/value pair.
 */
const WORDS = `
account actions active-session activity add-credits admin advanced-practice aggregator ai ai-assessment
ai-spend ai-usage all analytics annotated answer api api-requests applications apply apply-suggestions
apply-template approve articles assessment assets assign assigned-problems attachments attempts audio audit
audit-logs auth auto-fill auto-refresh autosave balance batch batches billing bootstrap branding bulk
by-feature by-jd by-plan by-resume cache calculate-score callback cancel candidate-coding-results candidates
careerbot_exec_ catalogues categories certification certifications change chat check claim cleaned clear
close code coding coding-performance coding-practice coding-test collect companies company compare comparison
complete completed config confirm consent context conversations correct corrections cost-analysis costs count
counts coupons cover-letter cpo cpu-usage create credit-costs credit-history credits current current-question
dashboard data data-export deactivate deduct default default-resume default-template delete delete-fix
delete_resume departments detailed devices disable docs done download download-pdf draft drafts education
email employment-info enable enforce english-essentials enhance enhancement escalate evaluate evaluate-video
execute experience export extension extract extract-url faculty faculty-assignments fastapi-cache
feature-access feature-flags features feedback final-report generate generate-description
generate-hr-questions generate-mr-tr-questions generate-notes generate-technical-questions generate-test
get_resume google growth guest health history ids import insights institution institutions internal interview
interview-followup interview-performance interview-step interview-step-async interviews invite invoice
invoices items jd jobs judge0 kb languages leaderboard linkedin list live live-sessions liveness login
login-url logout logs mark-paid mark-read match match-explanation matched matcher matching mcq-evaluation me
members memberships memory-usage message messages metrics mobile-redirect mock-grade-async mock-interview
mock-test monitoring move my-applications my-jobs native near-limit new-year next-question notes
notifications officer-lookup options orders override-plan overview paid-until pair pairing-code parent parse
parse-by-job parse-from-profile parse_resume parser password payment_history payment_status payments pdf
people picture plans pool practice preferences prefill premium preview previews principal-email priority
problem problems profile progress projects public publish purge quota rate read read-all readiness
realtime-stats recover recruiter refresh region reject remove rename renew renewal replenish reply report
report-issue reports resend reset reset-password resolve restore result resume resume-export resumes retry
retry-failed review review-queue revoke revoke-others role roster roster.csv run run-async save saved score
scored search seat-price seats section sections send-otp session sessions set-default settings setup signin
signout signup skills soft-deleted staff staff-lookup standing start startup state statistics stats status
stream students submissions submit submit-async submit-result subscription subscription-status suggestions
summary suspend sweep system system-config tasks team templates test-statistics test-ui tests ticket tickets
token tokens top-consumers topics trash trend trending-skills trial-end typing unread-count unsuspend update
upgrade upload upload-progressive uploads usage user user-progress users v1 v2 validate-coupon verify
verify-otp video-evaluation void weak-areas webhook ws
`;

export const PROXY_ROUTE_WORDS: ReadonlySet<string> = new Set(WORDS.split(/\s+/).filter(Boolean));
