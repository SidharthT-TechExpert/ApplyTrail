import type {
  ChangePasswordRequest,
  LoginRequest,
  RegisterRequest,
  UpdateProfileRequest,
} from '@jobtrack/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiClientError } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import {
  changePassword,
  fetchAuthConfig,
  fetchCurrentUser,
  loginWithEmail,
  logoutSession,
  registerAccount,
  updateUserProfile,
} from '@/services/auth.service';

export function useAuth() {
  const query = useQuery({
    queryKey: queryKeys.auth.me(),
    queryFn: fetchCurrentUser,
    retry: false,
    staleTime: 60_000,
  });

  const isUnauthorized = query.error instanceof ApiClientError && query.error.statusCode === 401;

  return {
    user: isUnauthorized ? null : (query.data?.user ?? null),
    isLoading: query.isLoading,
    isAuthenticated: !isUnauthorized && Boolean(query.data?.user),
    error: isUnauthorized ? null : query.error,
    refetch: query.refetch,
  };
}

export function useAuthConfig() {
  return useQuery({
    queryKey: queryKeys.auth.config(),
    queryFn: fetchAuthConfig,
    retry: false,
    staleTime: 60_000,
  });
}

export function useRegister() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: RegisterRequest) => registerAccount(payload),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.auth.me(), data);
    },
  });
}

export function useLogin() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: LoginRequest) => loginWithEmail(payload),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.auth.me(), data);
    },
  });
}

export function useLogout() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => logoutSession(),
    onSuccess: () => {
      queryClient.clear();
      queryClient.setQueryData(queryKeys.auth.me(), null);
    },
  });
}

export function useChangePassword() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: ChangePasswordRequest) => changePassword(payload),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.auth.me(), data);
    },
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateProfileRequest) => updateUserProfile(payload),
    onSuccess: (user) => {
      queryClient.setQueryData(queryKeys.auth.me(), { user });
    },
  });
}
