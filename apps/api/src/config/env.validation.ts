import { DEFAULT_TIMEZONE } from '@jobtrack/shared';
import { plainToInstance, Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
  validateSync,
} from 'class-validator';

export class EnvironmentVariables {
  @IsIn(['development', 'test', 'production'])
  NODE_ENV: 'development' | 'test' | 'production' = 'development';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT = 3001;

  @IsString()
  @IsNotEmpty()
  DATABASE_URL!: string;

  @IsString()
  @IsNotEmpty()
  DIRECT_URL!: string;

  @IsString()
  @IsNotEmpty()
  REDIS_URL!: string;

  @IsString()
  @IsNotEmpty()
  JWT_ACCESS_SECRET!: string;

  @IsString()
  @IsNotEmpty()
  JWT_REFRESH_SECRET!: string;

  @IsString()
  @IsNotEmpty()
  COOKIE_SECRET!: string;

  @IsOptional()
  @IsString()
  APP_URL?: string;

  @IsOptional()
  @IsString()
  API_URL?: string;

  @IsOptional()
  @IsString()
  CORS_ORIGINS?: string;

  @IsOptional()
  @IsEmail()
  BOOTSTRAP_ADMIN_EMAIL?: string;

  @IsOptional()
  @IsString()
  BOOTSTRAP_ADMIN_PASSWORD?: string;

  @IsOptional()
  @IsString()
  EMAIL_PROVIDER?: string;

  @IsOptional()
  @IsString()
  EMAIL_API_KEY?: string;

  @IsOptional()
  @IsString()
  EMAIL_FROM?: string;

  @IsOptional()
  @IsString()
  SMTP_HOST?: string;

  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? undefined : value,
  )
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  SMTP_PORT?: number;

  @IsOptional()
  @IsString()
  SMTP_USER?: string;

  @IsOptional()
  @IsString()
  VAPID_PUBLIC_KEY?: string;

  @IsOptional()
  @IsString()
  VAPID_PRIVATE_KEY?: string;

  @IsOptional()
  @IsString()
  VAPID_SUBJECT?: string;

  @IsString()
  @IsNotEmpty()
  TIMEZONE = DEFAULT_TIMEZONE;

  @IsOptional()
  @Transform(({ value }) => {
    if (
      value === undefined ||
      value === null ||
      value === '' ||
      value === false ||
      value === 'false'
    ) {
      return false;
    }
    if (value === true || value === 'true') {
      return true;
    }
    return value;
  })
  @IsBoolean()
  PUBLIC_REGISTRATION_ENABLED = false;
}

const PLACEHOLDER_TOKENS = ['replace-with-', 'changeme'];

function isPlaceholderValue(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  return PLACEHOLDER_TOKENS.some((token) => normalized.startsWith(token) || normalized === token);
}

function assertUrlScheme(name: string, raw: string, allowedProtocols: string[]): void {
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    throw new Error(`${name} must be a valid URL`);
  }
  if (!allowedProtocols.includes(parsed.protocol)) {
    throw new Error(`${name} must use one of [${allowedProtocols.join(', ')}]`);
  }
}

function validateCorsOrigins(raw: string): string[] {
  const origins = raw
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  if (origins.length === 0) {
    throw new Error('CORS_ORIGINS must contain at least one valid origin');
  }

  for (const origin of origins) {
    if (origin === '*' || origin.toLowerCase() === 'null') {
      throw new Error('CORS_ORIGINS must not contain "*" or "null"');
    }
    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error(`Invalid CORS_ORIGINS entry: ${origin}`);
    }
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== origin) {
      throw new Error(`CORS_ORIGINS entry must be an exact http/https origin: ${origin}`);
    }
  }

  return origins;
}

export function validateEnvironment(config: Record<string, unknown>): EnvironmentVariables {
  const validated = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });

  const errors = validateSync(validated, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    const messages = errors
      .map((err) => `${err.property}: ${Object.values(err.constraints ?? {}).join(', ')}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${messages}`);
  }

  assertUrlScheme('DATABASE_URL', validated.DATABASE_URL, ['postgresql:', 'postgres:']);
  assertUrlScheme('DIRECT_URL', validated.DIRECT_URL, ['postgresql:', 'postgres:']);
  assertUrlScheme('REDIS_URL', validated.REDIS_URL, ['redis:', 'rediss:']);

  const secretKeys = ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'COOKIE_SECRET'] as const;
  for (const key of secretKeys) {
    const trimmed = validated[key].trim();
    if (trimmed.length < 32) {
      throw new Error(`${key} must be at least 32 non-whitespace characters`);
    }
    if (validated.NODE_ENV === 'production' && isPlaceholderValue(trimmed)) {
      throw new Error(`Production environment cannot use placeholder value for ${key}`);
    }
  }

  const distinctSecrets = new Set(secretKeys.map((key) => validated[key].trim()));
  if (distinctSecrets.size !== secretKeys.length) {
    throw new Error(
      'JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, and COOKIE_SECRET must be distinct values',
    );
  }

  if (validated.BOOTSTRAP_ADMIN_EMAIL !== undefined && validated.NODE_ENV === 'production') {
    if (validated.BOOTSTRAP_ADMIN_EMAIL.trim().toLowerCase().endsWith('.local')) {
      throw new Error('Production environment cannot use a .local BOOTSTRAP_ADMIN_EMAIL');
    }
  }

  if (validated.BOOTSTRAP_ADMIN_PASSWORD !== undefined) {
    const trimmedPwd = validated.BOOTSTRAP_ADMIN_PASSWORD.trim();
    if (trimmedPwd.length < 12) {
      throw new Error('BOOTSTRAP_ADMIN_PASSWORD must be at least 12 non-whitespace characters');
    }
    if (validated.NODE_ENV === 'production' && isPlaceholderValue(trimmedPwd)) {
      throw new Error(
        'Production environment cannot use placeholder value for BOOTSTRAP_ADMIN_PASSWORD',
      );
    }
  }

  if (validated.NODE_ENV === 'production') {
    if (
      !validated.APP_URL?.trim() ||
      !validated.API_URL?.trim() ||
      !validated.CORS_ORIGINS?.trim()
    ) {
      throw new Error('APP_URL, API_URL, and CORS_ORIGINS are required in production');
    }
  } else {
    validated.APP_URL = validated.APP_URL?.trim() || 'http://localhost:5173';
    validated.API_URL = validated.API_URL?.trim() || 'http://localhost:3001';
    validated.CORS_ORIGINS = validated.CORS_ORIGINS?.trim() || 'http://localhost:5173';
  }

  assertUrlScheme('APP_URL', validated.APP_URL, ['http:', 'https:']);
  assertUrlScheme('API_URL', validated.API_URL, ['http:', 'https:']);
  validateCorsOrigins(validated.CORS_ORIGINS);

  return validated;
}
