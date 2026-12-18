import type {
  AuthConfigResponse,
  AuthResponse,
  AuthUser,
  ChangePasswordRequest,
  CsrfResponse,
  LoginRequest,
  LogoutResponse,
  RegisterRequest,
  UpdateProfileRequest,
} from '@jobtrack/shared';
import { apiClient } from '@/lib/api-client';

export function fetchCsrfToken(): Promise<CsrfResponse> {
  return apiClient<CsrfResponse>('/auth/csrf', { method: 'GET' });
}

export function fetchAuthConfig(): Promise<AuthConfigResponse> {
  return apiClient<AuthConfigResponse>('/auth/config', { method: 'GET' });
}

export function fetchCurrentUser(): Promise<AuthResponse> {
  return apiClient<AuthResponse>('/auth/me', { method: 'GET' });
}

export async function registerAccount(payload: RegisterRequest): Promise<AuthResponse> {
  await fetchCsrfToken();
  return apiClient<AuthResponse>('/auth/register', {
    method: 'POST',
    body: payload,
  });
}

export async function loginWithEmail(payload: LoginRequest): Promise<AuthResponse> {
  await fetchCsrfToken();
  return apiClient<AuthResponse>('/auth/login', {
    method: 'POST',
    body: payload,
  });
}

export async function logoutSession(): Promise<LogoutResponse> {
  await fetchCsrfToken();
  return apiClient<LogoutResponse>('/auth/logout', { method: 'POST' });
}

export async function changePassword(payload: ChangePasswordRequest): Promise<AuthResponse> {
  await fetchCsrfToken();
  return apiClient<AuthResponse>('/auth/change-password', {
    method: 'POST',
    body: payload,
  });
}

export async function updateUserProfile(payload: UpdateProfileRequest): Promise<AuthUser> {
  await fetchCsrfToken();
  return apiClient<AuthUser>('/users/me', {
    method: 'PATCH',
    body: payload,
  });
}
