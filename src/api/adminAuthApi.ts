import { httpClient } from '@/modules/foundation/http/http';
import logger from '@/modules/foundation/logger/logger';
import { clearAdminRoleCache } from '@/app/admin/_hooks/adminRoleCache';
import { getTenantId } from '@/modules/foundation/session/tenantStorage';
import { clearJobMatchSavedResumes } from '@/modules/foundation/session';
// ==================== INTERFACES ====================

/** Status code only -- never the axios error object, which carries credentials. */
function axiosStatus(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const response = (err as { response?: { status?: number } }).response;
  return response?.status;
}

export interface AdminBootstrapRequest {
  email: string;
  full_name: string;
  password: string;
}

export interface AdminBootstrapResponse {
  id: string;
  email: string;
  full_name: string;
  role: string;
  created_at: string;
}

export interface AdminSignUpRequest {
  email: string;
  full_name: string;
  password: string;
}

export interface AdminSignUpResponse {
  id: string;
  email: string;
  full_name: string;
  role: string;
  created_at: string;
}

export interface AdminLoginRequest {
  email: string;
  password: string;
  totp_code?: string;
}

export interface AdminLoginResponse {
  access_token: string;
  refresh_token?: string;
  token_type: string;
  expires_in?: number;
  admin_id?: string;
  role?: string;
}

export interface CurrentAdminResponse {
  id: string;
  email: string;
  username: string;
  full_name: string;
  role: string;
  status: string;
  totp_enabled: boolean;
  last_login: string | null;
  created_at: string;
}


export interface CreateAdminRequest {
  email: string;
  full_name: string;
  password: string;
  // LOWERCASE, because these are wire values, not TypeScript enum names.
  // `AdminRole` in careerbot-api is `platform_admin` / `admin` / `moderator` /
  // `support` (app/services/admin_service/models.py), and the sibling module
  // `adminManagementApi.ts` was rewritten lowercase in this same change for
  // exactly that reason. `createAdmin` posts this body verbatim with no
  // normalisation, so an uppercase union here would put a value on the wire
  // that matches no role the backend knows.
  //
  // SUPER_ADMIN is deliberately absent -- this path does not mint one.
  // platform_admin was absent by oversight, which made the role unrequestable
  // through this path even after every screen offered it.
  //
  // NOTE: `POST /admin/auth/admins` does not exist in careerbot-api today --
  // the admin auth router (mounted at /admin/auth) defines /bootstrap,
  // /signup, /list, /profile, /{admin_id}, /{admin_id}/role, /{admin_id}/status
  // and the auth routes, but no /admins. `createAdmin` therefore 404s
  // regardless of this union. Tracked separately; this type is corrected so it
  // is right when the endpoint lands rather than wrong in a second place.
  role: 'admin' | 'platform_admin' | 'moderator' | 'support';
}

export interface CreateAdminResponse {
  id: string;
  email: string;
  full_name: string;
  role: string;
  status: string;
  created_at: string;
}

export interface Setup2FAResponse {
  secret: string;
  qr_code_url: string;
  backup_codes: string[];
}

export interface Enable2FARequest {
  secret: string;
  totp_code: string;
  backup_codes: string[];
}

export interface Enable2FAResponse {
  success: boolean;
  message: string;
  totp_enabled: boolean;
}


/**
 * Get current authenticated admin's details
 * 
 * Returns:
 * - Admin ID
 * - Email
 * - Username
 * - Full name
 * - Role
 * - Status
 * - 2FA enabled status
 * - Last login timestamp
 * - Created timestamp
 */
export const getCurrentAdmin = async (): Promise<CurrentAdminResponse> => {
  try {
    const response = await httpClient.get<CurrentAdminResponse>('/admin/auth/profile');
    return response.data;
  } catch (error) {
    logger.error('Error fetching current admin details:', error);
    throw error;
  }
};


// ==================== ADMIN AUTH API FUNCTIONS ====================

/**
 * Bootstrap endpoint - Creates first super admin only if no admins exist
 * This should be called only once during initial system setup
 */
export const bootstrapAdmin = async (
  data: AdminBootstrapRequest
): Promise<AdminBootstrapResponse> => {
  try {
    const formData = new URLSearchParams();
    formData.append('email', data.email);
    formData.append('full_name', data.full_name);
    formData.append('password', data.password);

    const response = await httpClient.post<AdminBootstrapResponse>(
      '/admin/auth/bootstrap',
      formData,
      { 
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      }
    );
    return response.data;
  } catch (error) {
    logger.error('Error bootstrapping admin:', error);
    throw error;
  }
};

/**
 * Admin signup endpoint
 * Super admin assigns default role during signup
 */
export const adminSignUp = async (
  data: AdminSignUpRequest
): Promise<AdminSignUpResponse> => {
  try {
    const formData = new URLSearchParams();
    formData.append('email', data.email);
    formData.append('full_name', data.full_name);
    formData.append('password', data.password);

    const response = await httpClient.post<AdminSignUpResponse>(
      '/admin/auth/signup',
      formData,
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      }
    );
    return response.data;
  } catch (error) {
    logger.error('Error signing up admin:', error);
    throw error;
  }
};

/**
 * Admin login endpoint
 * Supports 2FA authentication with TOTP codes
 */
export const adminLogin = async (
  data: AdminLoginRequest
): Promise<AdminLoginResponse> => {
  try {
    // ✅ Backend sets httpOnly cookies automatically
    // ❌ No need to clear or manually store tokens

    // Create form data - backend expects 'username' field (OAuth2 standard)
    const formData = new URLSearchParams();
    formData.append('username', data.email);  // OAuth2 uses 'username' field
    formData.append('password', data.password);

    // Add TOTP code if provided (for 2FA)
    if (data.totp_code) {
      formData.append('totp_code', data.totp_code);
    }

    logger.info('🔐 Attempting admin login');

    // Clear cached role before login to ensure fresh role on next page access.
    // Reset the in-memory role cache too — SPA login (no full refresh) would
    // otherwise let a previous admin's role gate the UI for up to the TTL.
    clearAdminRoleCache();
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('admin_role');
    }

    const response = await httpClient.post<AdminLoginResponse>(
      '/admin/auth/login',
      formData,
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      }
    );

    logger.info('✅ Login successful');
    // Job Match's saved-resumes list is not tied to an account; drop the previous user's, as authApi.signIn does.
    clearJobMatchSavedResumes();

    // Store the actual token expiry from backend for accurate refresh timing
    // Validate expires_in: must be a positive number (clamp to reasonable range: 5 min - 24 hours)
    if (response.data.expires_in && !isNaN(response.data.expires_in) && response.data.expires_in > 0) {
      const expirySeconds = Math.max(5 * 60, Math.min(24 * 60 * 60, response.data.expires_in));
      localStorage.setItem('admin_token_expires_in_seconds', expirySeconds.toString());
    }

    // ✅ Backend sets httpOnly cookies - tokens are automatically sent with requests
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('adminTokenUpdated'));
    }

    return response.data;
  } catch (error: unknown) {
      // Do NOT log the axios error object: its `config.data` carries the
      // submitted username, password and TOTP code, and logger.ts emits
      // error arguments unredacted in production.
      logger.error('[Admin Auth] Login failed', { status: axiosStatus(error) });

    // Provide more detailed error information
    const axiosError = error as { response?: { status?: number; data?: unknown }; request?: unknown; message?: string };
    if (axiosError.response) {
      logger.error('Response status:', axiosError.response.status);
    } else if (axiosError.request) {
      logger.error('No response received:', axiosError.request);
    } else if (axiosError.message) {
      logger.error('Error setting up request:', axiosError.message);
    }

    throw error;
  }
};

/**
 * Create a new admin user (protected - requires super admin authentication)
 * This endpoint is for existing super admins to create additional admin accounts
 */
export const createAdmin = async (
  data: CreateAdminRequest
): Promise<CreateAdminResponse> => {
  try {
    const response = await httpClient.post<CreateAdminResponse>(
      '/admin/auth/admins',
      data,
      {
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );
    return response.data;
  } catch (error) {
    logger.error('Error creating admin:', error);
    throw error;
  }
};

/**
 * Admin logout endpoint
 * Clears auth tokens and redirects to login page
 * Uses a dedicated logout route that clears httpOnly cookies via Set-Cookie headers
 */
export const adminLogout = async (): Promise<void> => {
  try {
    // Call the logout API route which will clear cookies via Set-Cookie headers
    await fetch('/api/admin/auth/logout', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Tenant-Id': getTenantId(),
      },
      credentials: 'include',
    });
  } catch (error) {
    logger.error('Error logging out admin:', error);
  } finally {
    // Reset the in-memory role cache so a stale role can't survive logout.
    clearAdminRoleCache();
    if (typeof window !== 'undefined') {
      // Clear cached admin role from sessionStorage so next login uses fresh role
      sessionStorage.removeItem('admin_role');
      // Clear admin token expiry
      localStorage.removeItem('admin_token_expires_in_seconds');

      // Force redirect to admin login
      // Cookies are cleared via Set-Cookie headers from /api/admin/auth/logout
      window.location.href = '/admin/login';
    }
  }
};

// ==================== 2FA FUNCTIONS ====================

/**
 * Setup 2FA for admin account
 * Returns secret, QR code URL, and backup codes
 */
export const setup2FA = async (): Promise<Setup2FAResponse> => {
  try {
    const response = await httpClient.post<Setup2FAResponse>(
      '/admin/auth/2fa/setup'
    );
    return response.data;
  } catch (error) {
    logger.error('Error setting up 2FA:', error);
    throw error;
  }
};

/**
 * Enable 2FA for admin account
 * Requires secret, TOTP code, and backup codes
 * Returns authenticator app link for OTP generation
 */
export const enable2FA = async (
  data: Enable2FARequest
): Promise<Enable2FAResponse> => {
  try {
    const response = await httpClient.post<Enable2FAResponse>(
      '/admin/auth/2fa/enable',
      data,
      {
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );
    return response.data;
  } catch (error) {
    logger.error('Error enabling 2FA:', error);
    throw error;
  }
};

/**
 * Disable 2FA for admin account
 */
export const disable2FA = async (password: string): Promise<{ success: boolean }> => {
  try {
    const response = await httpClient.post<{ success: boolean }>(
      '/admin/auth/2fa/disable',
      { password },
      {
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );
    return response.data;
  } catch (error) {
    logger.error('Error disabling 2FA:', error);
    throw error;
  }
};

/**
 * Verify 2FA backup code
 * ✅ Backend sets httpOnly cookies automatically
 */
export const verify2FABackupCode = async (
  email: string,
  backup_code: string
): Promise<AdminLoginResponse> => {
  try {
    const response = await httpClient.post<AdminLoginResponse>(
      '/admin/auth/2fa/verify-backup',
      { email, backup_code },
      {
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );

    // ✅ Backend handles httpOnly cookie setting automatically
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('adminTokenUpdated'));
    }

    return response.data;
  } catch (error) {
    logger.error('Error verifying backup code:', error);
    throw error;
  }
};

/**
 * Refresh admin access token using refresh token
 * ✅ Backend sets httpOnly cookies automatically
 */
export const refreshAdminToken = async (): Promise<AdminLoginResponse> => {
  try {
    // ✅ httpOnly cookies are sent automatically by browser
    // ❌ No need to manually manage tokens
    const response = await httpClient.post<AdminLoginResponse>(
      '/admin/auth/refresh'
    );

    // Store the actual token expiry from backend for accurate refresh timing
    // Validate expires_in: must be a positive number (clamp to reasonable range: 5 min - 24 hours)
    if (response.data.expires_in && !isNaN(response.data.expires_in) && response.data.expires_in > 0) {
      const expirySeconds = Math.max(5 * 60, Math.min(24 * 60 * 60, response.data.expires_in));
      localStorage.setItem('admin_token_expires_in_seconds', expirySeconds.toString());
    }

    // ✅ Backend handles httpOnly cookie setting automatically
    if (typeof window !== 'undefined') {
      // Dispatch event to notify other tabs
      window.dispatchEvent(new Event('adminTokenUpdated'));
    }

    return response.data;
  } catch (error) {
    logger.error('Error refreshing admin token:', error);
    throw error;
  }
};
