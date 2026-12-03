"use client"
import React, { useEffect, useState } from "react"
import { Eye, EyeOff, X, User, Mail, Lock } from "lucide-react"
import { toast } from "sonner"
import axios from "axios"
import { useRouter } from "next/navigation"
import { signUp, signIn } from "@/modules/foundation/auth/doors/sessionAuth"
import { SignUpForm as ISignUpForm, LoginForm, ErrorState, LoadingState, FormType } from "@/modules/foundation/session/doors/authTypes"
import SocialLoginButtons from "./SocialLoginButtons"
import { mapAuthError, AUTH_ERROR_MESSAGES } from "@/modules/foundation/session/doors/authMessages"
import { sanitizeAuthRedirect, DEFAULT_AUTH_REDIRECT } from "@/modules/foundation/session/doors/authRedirect"
import OTPVerificationInput from "./OTPVerificationInput"
import { savePendingVerification } from "@/modules/foundation/session/doors/pendingVerification"

interface Props {
    open: boolean
    onClose: () => void
    initialFormType?: FormType
    redirectTo?: string
    onSuccess?: () => void
    /** Skip this modal's own backdrop/blur — use when it's already nested inside
     * another modal that renders its own backdrop, to avoid stacking two
     * expensive backdrop-blur layers (causes visible jank on open). */
    hideOverlay?: boolean
    /** College front door: sign in only. No "Sign up" switch and no social
     *  buttons -- a college's students are put on the roster by staff, and
     *  social sign-in does not work on college addresses. Forgot-password
     *  keeps the way back to the college door. */
    signInOnly?: boolean
    /** Sign-up and sign-in stay available, but without the Google/LinkedIn
     *  buttons. For the college invite page: social sign-in returns to the
     *  main site, whose cookies the college address never sees. */
    hideSocial?: boolean
}

/**
 * user_id from a sign-in 403 EMAIL_NOT_VERIFIED. careerbot-api's
 * http_exception_handler (core/exception_handler.py:216-236) puts every detail
 * key except message/error_code under error.details:
 *   {success: false, error: {message, error_code: "HTTP_403", details: {error: "EMAIL_NOT_VERIFIED", user_id}}}
 * Any other 403 (e.g. a suspended account) returns null.
 */
function getUnverifiedUserId(err: unknown): string | null {
    if (!axios.isAxiosError(err) || err.response?.status !== 403) return null
    const details = (err.response.data as { error?: { details?: { error?: unknown; user_id?: unknown } } } | undefined)
        ?.error?.details
    if (details?.error !== "EMAIL_NOT_VERIFIED") return null
    return typeof details.user_id === "string" && details.user_id ? details.user_id : null
}

const AuthModal: React.FC<Props> = ({ open, onClose, initialFormType = "signup", redirectTo, onSuccess, hideOverlay = false, signInOnly = false, hideSocial = false }) => {
    const router = useRouter()
    const authRedirectTo = sanitizeAuthRedirect(redirectTo)

    const [formType, setFormTypeState] = useState<FormType>(signInOnly ? "signin" : initialFormType)
    // Every switch goes through here, so no path (verification "back", the
    // switch link, the open-sync below) can reach the signup form when the
    // modal is the college door.
    const setFormType = (next: FormType) => setFormTypeState(signInOnly ? "signin" : next)
    const forgotPasswordHref = signInOnly
        ? "/forgot-password?return=%2Finstitution%2Flogin"
        : "/forgot-password"
    const [showPassword, setShowPassword] = useState(false)
    const [isEmailVerified, setIsEmailVerified] = useState(false)
    const [isVerifyingEmail, setIsVerifyingEmail] = useState(false)
    // password is held in React state only (for the auto sign-in after the
    // code is accepted); it is never written to web storage.
    const [verificationData, setVerificationData] = useState<{ userId: string; email: string; password: string; fromSignIn?: boolean } | null>(null)

    const [signUpForm, setSignUpForm] = useState<ISignUpForm>({ email: "", username: "", password: "" })
    const [loginForm, setLoginForm] = useState<LoginForm>({ email: "", password: "" })

    const [errors, setErrors] = useState<ErrorState>({ email: "", username: "", password: "", login: "" })
    const [loading, setLoading] = useState<LoadingState>({ signUp: false, login: false })

    // Sync formType whenever the modal opens
    useEffect(() => {
        if (open) setFormTypeState(signInOnly ? "signin" : initialFormType)
    }, [open, initialFormType, signInOnly])

    // Check for email verified in sessionStorage (set by home page)
    useEffect(() => {
        if (sessionStorage.getItem("emailVerified") === "true") {
            setIsEmailVerified(true)
            setFormTypeState("signin")
            sessionStorage.removeItem("emailVerified")
        }
    }, [])

    // Clear errors when switching between signup and signin
    useEffect(() => {
        setErrors({ email: "", username: "", password: "", login: "" })
    }, [formType])

    // handleChange for both forms
    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target
        if (formType === "signup") setSignUpForm((p) => ({ ...p, [name]: value }))
        else setLoginForm((p) => ({ ...p, [name]: value }))
        // A wrong-credentials sign-in error is shared by email and password, so
        // editing either sign-in field clears the whole credential error at once.
        setErrors((prev) =>
            formType === "signin" && (name === "email" || name === "password")
                ? { email: "", username: "", password: "", login: "" }
                : { ...prev, [name]: "" }
        )
    }

    // ================== SIGN UP ==================
    const handleSignUp = async () => {
        setErrors({ email: "", username: "", password: "", login: "" })
        setLoading((prev) => ({ ...prev, signUp: true }))
        try {
            const response = await signUp(signUpForm)

            if (response.id) {
                toast.success("Account created! Verification email sent.")
                // Store pending verification for the recovery banner if the user closes the modal
                savePendingVerification({ userId: response.id, email: signUpForm.email })
                setVerificationData({
                    userId: response.id,
                    email: signUpForm.email,
                    password: signUpForm.password,
                })
                setIsVerifyingEmail(true)
            } else {
                setLoading((prev) => ({ ...prev, signUp: false }))
                setErrors({ email: "", username: "", password: "", login: "Account creation failed. Please try again." })
                toast.error("Account creation failed. Please try again.")
            }
        } catch (err) {
            handleApiError(err, false)
            setLoading((prev) => ({ ...prev, signUp: false }))
        }
    }

    // ================== LOGIN ==================
    const handleLogin = async () => {
        setErrors({ email: "", username: "", password: "", login: "" })
        setLoading((prev) => ({ ...prev, login: true }))
        try {
            // Tenant ID is auto-generated and set in context
            // httpClient will add X-Tenant-Id header automatically
            await signIn(loginForm)
            toast.success("Login successful! Redirecting...")
            setLoginForm({ email: "", password: "" })
            // Reset the refresh timestamp so useTokenRefresh doesn't immediately
            // fire a refresh attempt on dashboard mount due to a stale previous-session timestamp.
            localStorage.setItem('token_last_refreshed_at', Date.now().toString())
            if (onSuccess) { onSuccess(); onClose(); } else { window.location.href = authRedirectTo; onClose(); }
        } catch (err) {
            // Unverified account: careerbot-api answers 403 EMAIL_NOT_VERIFIED
            // with the user_id (user_service/service.py:479-491, only after the
            // password matched). That is all the OTP step needs, so a user who
            // signed up in another browser -- no pendingEmailVerification
            // record here -- can still enter their code instead of dead-ending.
            const unverifiedUserId = getUnverifiedUserId(err)
            if (unverifiedUserId) {
                setVerificationData({
                    userId: unverifiedUserId,
                    email: loginForm.email,
                    password: loginForm.password,
                    fromSignIn: true,
                })
                setIsVerifyingEmail(true)
                return
            }
            handleApiError(err, true)
        } finally {
            setLoading((prev) => ({ ...prev, login: false }))
        }
    }

    // ================== API Error Handling ==================
    const handleApiError = (err: unknown, isLogin = false) => {
        if (axios.isAxiosError(err)) {
            const res = err.response
            const newErrors: ErrorState = { email: "", username: "", password: "", login: "" }

            // No response at all — the request never completed (timeout, offline, server
            // unreachable). There is no status or body to branch on, so report the
            // connection failure instead of falling through to the field-error parsing.
            if (!res) {
                const timedOut = err.code === "ECONNABORTED" || err.code === "ETIMEDOUT"
                console.warn(
                    `[auth:${isLogin ? 'signin' : 'signup'}] no response (${err.code ?? 'unknown'}): ${err.message}`
                )
                const errorMessage = timedOut
                    ? "The server took too long to respond. Please try again."
                    : AUTH_ERROR_MESSAGES.NETWORK_ERROR
                newErrors.login = errorMessage
                // Highlight both email and password fields on network error
                newErrors.email = errorMessage
                newErrors.password = errorMessage
                setErrors(newErrors)
                return
            }

            console.error(`[auth:${isLogin ? 'signin' : 'signup'}] status=${res.status}`, res.data)

            // Backend uses OAuth2 form-data convention on /signin, so the email field
            // is reported as "username". Re-map to "email" for the login UI.
            const normaliseField = (field: string): string =>
                isLogin && field === 'username' ? 'email' : field

            const cleanMessage = (raw: string): string => {
                let msg = raw
                if (msg.includes('Value error,')) msg = msg.replace('Value error,', '').trim()
                if (msg.includes(':')) msg = msg.split(':').slice(1).join(':').trim()
                return msg
            }

            // For login, always check if we need to set both email and password for generic messages
            if (isLogin && res?.data?.error?.message) {
                const msg = res.data.error.message as string
                const msgLower = msg.toLowerCase()
                if (msgLower.includes('email') && msgLower.includes('password')) {
                    // Generic "invalid email or password" - highlight both fields
                    newErrors.email = msg
                    newErrors.password = msg
                    setErrors(newErrors)
                    return
                }
            }

            // Handle new backend validation error format (envelope with validation_errors)
            if (res?.data?.error?.details?.validation_errors) {
                const validationErrors: Array<{ field: string; message: string }> =
                    res.data.error.details.validation_errors
                let anyMapped = false
                for (const v of validationErrors) {
                    const field = normaliseField(v.field)
                    if (field in newErrors && !newErrors[field as keyof ErrorState]) {
                        newErrors[field as keyof ErrorState] = cleanMessage(v.message)
                        anyMapped = true
                        if (isLogin) break // For login, only show first error
                    }
                }
                // If no errors mapped to a field, show the first one in login field
                if (!anyMapped && validationErrors.length > 0) {
                    newErrors.login = cleanMessage(validationErrors[0].message)
                }
                setErrors(newErrors)
            }
            // Handle FastAPI 422 validation format (detail array) — applies to login & signup
            else if (res?.status === 422 && Array.isArray(res.data.detail)) {
                let anyMapped = false
                for (const d of res.data.detail) {
                    const rawField = d.loc[d.loc.length - 1]
                    const field = normaliseField(rawField)
                    if (field in newErrors && !newErrors[field as keyof ErrorState]) {
                        newErrors[field as keyof ErrorState] = cleanMessage(d.msg)
                        anyMapped = true
                        if (isLogin) break // For login, only show first error
                    }
                }
                // If no errors mapped to a field, show the first one in login field
                if (!anyMapped && res.data.detail.length > 0) {
                    newErrors.login = cleanMessage(res.data.detail[0].msg)
                }
                setErrors(newErrors)
            }
            // Handle direct error message from backend
            else if (res?.data?.error?.message) {
                const msg = res.data.error.message as string
                const msgLower = msg.toLowerCase()
                if (!isLogin && msgLower.includes('username')) {
                    newErrors.username = msg
                } else if (!isLogin && msgLower.includes('email')) {
                    newErrors.email = msg
                } else {
                    newErrors.login = msg
                }
                setErrors(newErrors)
            }
            // Handle generic error messages with safe, user-friendly mapping.
            // Merge the HTTP status into the data so mapAuthError can identify 5xx
            // errors (e.g. 502 when the backend is unreachable) and return the
            // correct SERVER_ERROR message instead of the generic fallback.
            else {
                const context = isLogin ? 'login' : 'signup'
                const errorPayload = res?.data
                    ? { ...res.data, status: res.status }
                    : err
                const safeMessage = mapAuthError(errorPayload, context)
                const rawMsg = (
                    res?.data?.detail || res?.data?.message || res?.data?.error || ''
                ).toString().toLowerCase()
                if (!isLogin && rawMsg.includes('username')) {
                    newErrors.username = safeMessage
                } else if (!isLogin && rawMsg.includes('email')) {
                    newErrors.email = safeMessage
                } else if (isLogin && (res?.status === 401 || (res?.status && res.status >= 500))) {
                    // For login failures (401 Unauthorized) or server errors (5xx), highlight both fields
                    newErrors.email = safeMessage
                    newErrors.password = safeMessage
                } else {
                    newErrors.login = safeMessage
                }
                setErrors(newErrors)
            }
        } else {
            setErrors((prev) => ({ ...prev, login: "Something went wrong. Please try again." }))
        }
    }

    const renderLoginForm = () => {
        const hasAnyError = !!(errors.email || errors.password || errors.login)
        const emailHasError = hasAnyError
        const passwordHasError = hasAnyError

        return (
            <form onSubmit={(e) => { e.preventDefault(); handleLogin(); }} className="flex flex-col gap-4">
                {/* Email Field */}
                <div className="mb-4">
                    <label htmlFor="login-email" className="text-sm font-semibold text-gray-900 mb-2 block">Email address</label>
                    <div className="relative">
                        <Mail className="absolute left-3 top-3.5 text-gray-400" size={18} />
                        <input
                            type="email"
                            name="email"
                            autoFocus
                            placeholder="name@example.com"
                            value={loginForm.email}
                            onChange={handleChange}
                            data-testid="login-email-input"
                            id="login-email"
                            className={emailHasError ? 'w-full rounded-md pl-10 pr-4 py-3 text-sm text-gray-800 placeholder-gray-400 outline-none focus:ring-2 transition-all bg-red-50 border-2 border-red-400 focus:ring-red-300' : 'w-full rounded-md pl-10 pr-4 py-3 text-sm text-gray-800 placeholder-gray-400 outline-none focus:ring-2 transition-all bg-white border border-gray-300 focus:ring-blue-200 focus:border-blue-400'}
                        />
                    </div>
                </div>

                {/* Password Field */}
                <div className="mb-4">
                    <label htmlFor="login-password" className="text-sm font-semibold text-gray-900 mb-2 block">Password</label>
                    <div
                        className="relative rounded-md p-0"
                        style={{
                            backgroundColor: errors.password || errors.email || errors.login ? '#fef2f2' : 'transparent',
                            border: errors.password || errors.email || errors.login ? '2px solid #f87171' : 'none',
                            transition: 'all 0.2s'
                        }}
                    >
                        <Lock className="absolute left-3 top-3.5 text-gray-400" size={18} />
                        <input
                            type={showPassword ? "text" : "password"}
                            name="password"
                            placeholder="Enter your password"
                            value={loginForm.password}
                            onChange={handleChange}
                            data-testid="login-password-input"
                            id="login-password"
                            className="password-field w-full rounded-md pl-10 pr-10 py-3 text-sm text-gray-800 placeholder-gray-400 outline-none focus:ring-2 transition-all bg-transparent border-0"
                            style={{
                                boxShadow: errors.password || errors.email || errors.login ? '0 0 0 2px #fca5a5 inset' : 'none'
                            }}
                        />
                        <button
                            type="button"
                            onClick={() => setShowPassword((p) => !p)}
                            data-testid="toggle-login-password-btn"
                            aria-label="Toggle password visibility"
                            className="absolute inset-y-0 right-3 flex items-center text-gray-400 hover:text-gray-600 transition-colors"
                        >
                            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                    </div>
                    {(errors.password || errors.email || errors.login) && <p role="alert" className="text-red-500 text-xs mt-1">{errors.password || errors.email || errors.login}</p>}
                </div>

                <div className="flex justify-end mb-4">
                    <button
                        type="button"
                        data-testid="forgot-password-link"
                        className="text-xs font-semibold cursor-pointer text-blue-600 hover:text-blue-700 transition-colors"
                        onClick={() => {
                            router.push(forgotPasswordHref)
                            onClose()
                        }}
                    >
                        Forgot Password?
                    </button>
                </div>

                <button
                    type="submit"
                    disabled={loading.login}
                    data-testid="login-submit-btn"
                    className="w-full py-3 rounded-md font-semibold text-white text-sm bg-blue-600 hover:bg-blue-700 transition-all disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
                >
                    {loading.login ? (
                        <>
                            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                            Signing in...
                        </>
                    ) : (
                        "Sign in"
                    )}
                </button>
            </form>
        )
    }


    const renderAuthForm = () => {
        // Show OTP verification during signup flow
        if (isVerifyingEmail && verificationData) {
            return (
                <OTPVerificationInput
                    userId={verificationData.userId}
                    email={verificationData.email}
                    password={verificationData.password}
                    // From sign-in no code was just sent (it may have expired),
                    // so Resend is available immediately.
                    initialResendCooldown={verificationData.fromSignIn ? 0 : undefined}
                    notice={verificationData.fromSignIn
                        ? "Your email isn't verified yet. Enter the code from your verification email, or tap Resend for a new one."
                        : undefined}
                    onSuccess={() => {
                        // Clear pending verification from localStorage on success
                        localStorage.removeItem('pendingEmailVerification')
                        setIsVerifyingEmail(false)
                        setLoading((prev) => ({ ...prev, signUp: false }))
                        // Call parent onSuccess callback if provided
                        if (onSuccess) {
                            onSuccess()
                            onClose()
                        } else {
                            // New users always go to onboarding first. If a specific redirect
                            // was intended (not the default), append it as ?next= so onboarding
                            // can forward them after profile setup.
                            onClose()
                            if (authRedirectTo !== DEFAULT_AUTH_REDIRECT) {
                                window.location.href = `/onboarding?next=${encodeURIComponent(authRedirectTo)}`
                            } else {
                                window.location.href = "/onboarding"
                            }
                        }
                    }}
                    onClose={() => {
                        // Keep pending verification in localStorage so user can recover
                        // (Don't clear it - let user resume from recovery option if they closed modal)
                        const backTo = verificationData.fromSignIn ? "signin" : "signup"
                        setIsVerifyingEmail(false)
                        setVerificationData(null)
                        setFormType(backTo)
                        setLoading((prev) => ({ ...prev, signUp: false }))
                    }}
                />
            )
        }

        // Show verified email message when redirected from email verification
        if (isEmailVerified && formType === "signin") {
            return (
                <>
                    <div className="text-center mb-6">
                        <div className="mb-4 flex justify-center">
                            <div className="bg-green-100 rounded-full p-4">
                                <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                            </div>
                        </div>
                        <h1 className="text-xl font-semibold text-green-600 mb-2">Email Verified!</h1>
                        <p className="text-gray-600">Your email has been successfully verified. Please log in with your credentials to access your account.</p>
                    </div>
                    {renderLoginForm()}
                </>
            )
        }

        const activeSignupError = formType === "signup"
            ? (errors.username ? 'username' : errors.email ? 'email' : errors.password ? 'password' : null)
            : (errors.password ? 'password' : errors.email ? 'email' : errors.login ? 'login' : null)

        return (
            <>
                <div className="text-center mb-6">
                    <h1 className="text-2xl font-bold text-gray-900">
                        {formType === "signup" ? "Create your account" : "Welcome back"}
                    </h1>
                    <p className="text-gray-500 text-sm mt-2">
                        {formType === "signup"
                            ? "Start with your CareerBOT account."
                            : "Sign in to continue your career journey"}
                    </p>
                </div>

                {/* Username Field (Signup Only) */}
                {formType === "signup" && (
                    <div className="mb-4">
                        <label htmlFor="signup-username" className="text-sm font-semibold text-gray-900 mb-2 block">Username</label>
                        <div className="relative">
                            <User className="absolute left-3 top-3.5 text-gray-400" size={18} />
                            <input
                                type="text"
                                name="username"
                                autoFocus
                                placeholder="Enter username"
                                value={signUpForm.username}
                                onChange={handleChange}
                                data-testid="signup-username-input"
                                id="signup-username"
                                className={`w-full rounded-md pl-10 pr-4 py-3 border text-sm text-gray-800 placeholder-gray-400 outline-none focus:ring-2 transition-all ${activeSignupError === 'username' ? 'bg-red-50 border-red-400 focus:ring-red-300' : 'bg-white border-gray-300 focus:border-blue-400 focus:ring-blue-200'}`}
                            />
                        </div>
                        {activeSignupError === 'username' && <p role="alert" className="text-red-500 text-xs mt-1">{errors.username}</p>}
                    </div>
                )}

                {/* Email Field */}
                <div className="mb-4">
                    <label htmlFor="signup-email" className="text-sm font-semibold text-gray-900 mb-2 block">Email</label>
                    <div className="relative">
                        <Mail className="absolute left-3 top-3.5 text-gray-400" size={18} />
                        <input
                            type="email"
                            name="email"
                            placeholder="name@example.com"
                            value={formType === "signup" ? signUpForm.email : loginForm.email}
                            onChange={handleChange}
                            data-testid="signup-email-input"
                            id="signup-email"
                            className={`w-full rounded-md pl-10 pr-4 py-3 border text-sm text-gray-800 placeholder-gray-400 outline-none focus:ring-2 transition-all ${activeSignupError === 'email' || (formType === 'signin' && !!errors.email && !!errors.password) ? 'bg-red-50 border-red-400 focus:ring-red-300' : 'bg-white border-gray-300 focus:border-blue-400 focus:ring-blue-200'}`}
                        />
                    </div>
                    {activeSignupError === 'email' && (formType === "signup" || !(errors.email && errors.password)) && <p role="alert" className="text-red-500 text-xs mt-1">{errors.email}</p>}
                </div>

                {/* Password Field */}
                <div className="mb-4">
                    <label htmlFor="signup-password" className="text-sm font-semibold text-gray-900 mb-2 block">Password</label>
                    <div className="relative">
                        <Lock className="absolute left-3 top-3.5 text-gray-400" size={18} />
                        <input
                            type={showPassword ? "text" : "password"}
                            name="password"
                            placeholder="Enter your password"
                            value={formType === "signup" ? signUpForm.password : loginForm.password}
                            onChange={handleChange}
                            data-testid="signup-password-input"
                            id="signup-password"
                            className={`password-field w-full rounded-md pl-10 pr-10 py-3 border text-sm text-gray-800 placeholder-gray-400 outline-none focus:ring-2 transition-all ${(activeSignupError === 'email' && errors.email && errors.password) || activeSignupError === 'password' || activeSignupError === 'login' ? 'bg-red-50 border-red-400 focus:ring-red-300' : 'bg-white border-gray-300 focus:border-blue-400 focus:ring-blue-200'}`}
                        />
                        <button
                            type="button"
                            onClick={() => setShowPassword((p) => !p)}
                            data-testid="toggle-password-btn"
                            aria-label="Toggle password visibility"
                            className="absolute inset-y-0 right-3 flex items-center text-gray-400 hover:text-gray-600 transition-colors"
                        >
                            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                    </div>
                    {(formType === "signup" ? activeSignupError === 'password' : errors.password) && <p role="alert" className="text-red-500 text-xs mt-1">{errors.password}</p>}
                    {errors.login && !errors.email && !errors.password && <p role="alert" className="text-red-500 text-xs mt-1">{errors.login}</p>}
                </div>

                {/* Forgot Password Link (Signin Only) */}
                {formType === "signin" && (
                    <div className="flex justify-end mb-4">
                        <button
                            type="button"
                            data-testid="forgot-password-link"
                            className="text-xs font-semibold cursor-pointer text-blue-600 hover:text-blue-700 transition-colors"
                            onClick={() => {
                                router.push(forgotPasswordHref)
                                onClose()
                            }}
                        >
                            Forgot Password?
                        </button>
                    </div>
                )}

                {/* Submit Button */}
                <button
                    onClick={formType === "signup" ? handleSignUp : handleLogin}
                    disabled={formType === "signup" ? loading.signUp : loading.login}
                    data-testid="auth-submit-btn"
                    className="w-full py-3 rounded-md font-semibold text-white text-sm bg-blue-600 hover:bg-blue-700 transition-all disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
                >
                    {formType === "signup" ? (
                        loading.signUp ? (
                            <>
                                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                Creating account...
                            </>
                        ) : (
                            "Create Account"
                        )
                    ) : loading.login ? (
                        <>
                            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                            Signing in...
                        </>
                    ) : (
                        "Sign in"
                    )}
                </button>

                {!signInOnly && !hideSocial && (
                    <>
                        {/* Divider */}
                        <div className="flex items-center my-4">
                            <div className="grow h-px bg-gray-300"></div>
                            <p className="text-gray-500 text-center px-4 text-xs font-semibold">
                                Or continue with
                            </p>
                            <div className="grow h-px bg-gray-300"></div>
                        </div>

                        {/* Social Login Buttons */}
                        <SocialLoginButtons redirectTo={authRedirectTo} />
                    </>
                )}

                {/* Consent notice (restored from develop2): kept below both the
                    submit and the social buttons so it covers every way to continue. */}
                <div className="text-xs text-center text-[#7B698F] mt-4 space-y-1">
                    <p>
                        By continuing, you agree to our <b className="text-[#371A62] font-semibold">Terms</b> and <b className="text-[#371A62] font-semibold">Privacy Policy</b>
                    </p>
                    <p>Your data is secure & encrypted</p>
                </div>

                {/* Switch Form Link */}
                {!signInOnly && (
                <p className="text-sm text-center mt-4 text-gray-700">
                    {formType === "signup" ? (
                        <>
                            Already have an account?{" "}
                            <span
                                onClick={() => setFormType("signin")}
                                data-testid="switch-to-signin-link"
                                className="text-blue-600 font-semibold cursor-pointer hover:text-blue-700 transition-colors"
                            >
                                Sign in
                            </span>
                        </>
                    ) : (
                        <>
                            Don&apos;t have an account?{" "}
                            <span
                                onClick={() => setFormType("signup")}
                                data-testid="switch-to-signup-link"
                                className="text-blue-600 font-semibold cursor-pointer hover:text-blue-700 transition-colors"
                            >
                                Sign up
                            </span>
                        </>
                    )}
                </p>
                )}
            </>
        )
    }

    if (!open) return null

    const handleModalClose = () => {
        // Reset verification state when closing
        if (isVerifyingEmail) {
            setIsVerifyingEmail(false)
            setVerificationData(null)
            setLoading((prev) => ({ ...prev, signUp: false }))
        }
        onClose()
    }

    return (
        <div className={`fixed inset-0 flex items-center justify-center z-50 p-4 ${hideOverlay ? "" : "bg-black/60 backdrop-blur-md"}`}>
            <div className="relative w-full max-w-124 h-160 p-8 rounded-[28px] shadow-2xl bg-white ring-1 ring-gray-200">
                <button
                    onClick={handleModalClose}
                    data-testid="auth-modal-close-btn"
                    aria-label="Close modal"
                    className="absolute top-5 right-5 p-1.5 cursor-pointer hover:bg-gray-100 rounded-full transition-colors"
                >
                    <X className="h-4 w-4 text-gray-500" />
                </button>
                {/* render form for both signup and login */}
                {renderAuthForm()}
            </div>
        </div>
    )
}

export default AuthModal
