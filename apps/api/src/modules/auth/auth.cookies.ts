import type { CookieOptions, Response } from 'express';
import { CSRF_COOKIE_NAME } from '../../common/guards/csrf.guard';
import { ACCESS_COOKIE_NAME } from '../../common/guards/jwt-auth.guard';

export const REFRESH_COOKIE_NAME = 'refresh_token';
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;

export function setAuthCookies(
  res: Response,
  accessToken: string,
  refreshToken: string,
  csrfToken: string,
  isProduction: boolean,
  persistent = true,
): void {
  const baseHttpOnlyOptions: CookieOptions = {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
  };

  res.cookie(ACCESS_COOKIE_NAME, accessToken, {
    ...baseHttpOnlyOptions,
    ...(persistent ? { maxAge: ACCESS_TOKEN_TTL_SECONDS * 1000 } : {}),
  });

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    ...baseHttpOnlyOptions,
    path: '/api/v1/auth',
    ...(persistent ? { maxAge: REFRESH_TOKEN_TTL_SECONDS * 1000 } : {}),
  });

  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
    ...(persistent ? { maxAge: REFRESH_TOKEN_TTL_SECONDS * 1000 } : {}),
  });
}

export function clearAuthCookies(res: Response, isProduction: boolean): void {
  const baseOptions: CookieOptions = {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
  };

  res.clearCookie(ACCESS_COOKIE_NAME, baseOptions);
  res.clearCookie(REFRESH_COOKIE_NAME, { ...baseOptions, path: '/api/v1/auth' });
  res.clearCookie(CSRF_COOKIE_NAME, {
    httpOnly: false,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
  });
}
