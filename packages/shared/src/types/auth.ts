import type { AccountStatus, UserRole } from '../constants/enums.js';

export interface AuthUser {
  id: string;
  email: string;
  fullName?: string | null;
  role: UserRole;
  accountStatus: AccountStatus;
  timezone: string;
  createdAt: string;
  updatedAt: string;
}

export interface LoginRequest {
  email: string;
  password: string;
  rememberMe?: boolean;
}

export interface RegisterRequest {
  fullName?: string;
  email: string;
  password: string;
  timezone?: string;
}

export interface UpdateProfileRequest {
  fullName?: string;
  timezone?: string;
}

export interface AuthConfigResponse {
  publicRegistrationEnabled: boolean;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface AuthResponse {
  user: AuthUser;
}

export interface CsrfResponse {
  csrfToken: string;
}

export interface LogoutResponse {
  success: boolean;
}
