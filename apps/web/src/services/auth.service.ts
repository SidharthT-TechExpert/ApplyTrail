import type {
  AuthResponse,
  ChangePasswordRequest,
  CsrfResponse,
  LoginRequest,
  LogoutResponse,
} from '@jobtrack/shared';
import { apiClient } from '@/lib/api-client';

export function fetchCsrfToken(): Promise<CsrfResponse> {
  return apiClient<CsrfResponse>('/auth/csrf', { method: 'GET' });
}

export function fetchCurrentUser(): Promise<AuthResponse> {
  return apiClient<AuthResponse>('/auth/me', { method: 'GET' });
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
