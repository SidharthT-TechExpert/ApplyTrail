import type { HealthStatusResponse } from '@jobtrack/shared';
import { apiClient } from '@/lib/api-client';

export function fetchApiHealth(): Promise<HealthStatusResponse> {
  return apiClient<HealthStatusResponse>('/health', {
    method: 'GET',
    allowStatusCodes: [503],
  });
}
