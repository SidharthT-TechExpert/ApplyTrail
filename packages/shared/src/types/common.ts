export interface ApiErrorResponse {
  statusCode: number;
  error: string;
  message: string | string[];
  timestamp: string;
  path: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  meta: PaginationMeta;
}

export interface HealthDependencyCheck {
  status: 'up' | 'down';
  latencyMs?: number;
}

export interface HealthStatusResponse {
  status: 'ok' | 'degraded';
  timestamp: string;
  checks: {
    database: HealthDependencyCheck;
    redis: HealthDependencyCheck;
  };
}
