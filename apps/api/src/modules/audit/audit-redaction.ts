const REDACTED_KEYS = new Set([
  'password',
  'currentpassword',
  'newpassword',
  'passwordhash',
  'token',
  'accesstoken',
  'refreshtoken',
  'csrftoken',
  'cookie',
  'authorization',
  'secret',
  'authkey',
  'publickey',
  'notes',
  'privatenotes',
  'jobdescription',
  'preparationnotes',
  'interviewerdetails',
  'questionstoprepare',
  'feedback',
  'followupnotes',
]);

export function sanitizeAuditMetadata(
  input: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!input) {
    return undefined;
  }

  const sanitizeValue = (value: unknown, depth: number): unknown => {
    if (depth > 4) {
      return '[Truncated]';
    }
    if (Array.isArray(value)) {
      return value.slice(0, 25).map((item) => sanitizeValue(item, depth + 1));
    }
    if (value !== null && typeof value === 'object') {
      const out: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
        if (REDACTED_KEYS.has(key.toLowerCase())) {
          out[key] = '[REDACTED]';
        } else {
          out[key] = sanitizeValue(val, depth + 1);
        }
      }
      return out;
    }
    if (typeof value === 'string' && value.length > 500) {
      return `${value.slice(0, 500)}...`;
    }
    return value;
  };

  return sanitizeValue(input, 0) as Record<string, unknown>;
}
