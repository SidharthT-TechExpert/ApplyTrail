import type { UserRole } from '@jobtrack/shared';

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: UserRole;
  timezone: string;
  tokenVersion: number;
  jti: string;
}

export interface JwtTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  tokenVersion: number;
  jti: string;
  type: 'access' | 'refresh';
  persistent?: boolean;
  exp?: number;
  iat?: number;
}
