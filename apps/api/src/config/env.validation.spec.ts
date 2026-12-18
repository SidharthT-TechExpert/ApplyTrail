import { validateEnvironment } from './env.validation';

const validDevEnv = {
  NODE_ENV: 'development',
  PORT: '3001',
  DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/jobtrack',
  DIRECT_URL: 'postgresql://postgres:postgres@localhost:5432/jobtrack',
  REDIS_URL: 'redis://localhost:6379',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'b'.repeat(32),
  COOKIE_SECRET: 'c'.repeat(32),
  TIMEZONE: 'Asia/Kolkata',
};

describe('validateEnvironment', () => {
  it('accepts valid development config and applies local URL defaults', () => {
    const result = validateEnvironment(validDevEnv);
    expect(result.APP_URL).toBe('http://localhost:5173');
    expect(result.CORS_ORIGINS).toBe('http://localhost:5173');
    expect(result.PUBLIC_REGISTRATION_ENABLED).toBe(false);

    expect(
      validateEnvironment({ ...validDevEnv, PUBLIC_REGISTRATION_ENABLED: 'true' })
        .PUBLIC_REGISTRATION_ENABLED,
    ).toBe(true);
    expect(() =>
      validateEnvironment({ ...validDevEnv, PUBLIC_REGISTRATION_ENABLED: 'not-a-boolean' }),
    ).toThrow();
  });

  it('rejects whitespace-only or identical secrets', () => {
    expect(() =>
      validateEnvironment({
        ...validDevEnv,
        JWT_ACCESS_SECRET: ' '.repeat(35),
      }),
    ).toThrow(/at least 32 non-whitespace/);

    expect(() =>
      validateEnvironment({
        ...validDevEnv,
        JWT_REFRESH_SECRET: validDevEnv.JWT_ACCESS_SECRET,
      }),
    ).toThrow(/distinct values/);
  });

  it('rejects placeholders and missing URLs in production', () => {
    expect(() =>
      validateEnvironment({
        ...validDevEnv,
        NODE_ENV: 'production',
        APP_URL: 'https://app.jobtrack.dev',
        API_URL: 'https://api.jobtrack.dev',
        CORS_ORIGINS: 'https://app.jobtrack.dev',
        JWT_ACCESS_SECRET: 'REPLACE-WITH-something-long-enough-for-32-chars',
      }),
    ).toThrow(/placeholder/);

    expect(() =>
      validateEnvironment({
        ...validDevEnv,
        NODE_ENV: 'production',
      }),
    ).toThrow(/required in production/);
  });

  it('rejects .local BOOTSTRAP_ADMIN_EMAIL in production', () => {
    expect(() =>
      validateEnvironment({
        ...validDevEnv,
        NODE_ENV: 'production',
        APP_URL: 'https://app.jobtrack.dev',
        API_URL: 'https://api.jobtrack.dev',
        CORS_ORIGINS: 'https://app.jobtrack.dev',
        BOOTSTRAP_ADMIN_EMAIL: 'owner@jobtrack.local',
      }),
    ).toThrow(/\.local/);
  });

  it('rejects wildcard or invalid CORS_ORIGINS and invalid DB schemes', () => {
    expect(() =>
      validateEnvironment({
        ...validDevEnv,
        CORS_ORIGINS: '*',
      }),
    ).toThrow(/CORS_ORIGINS/);

    expect(() =>
      validateEnvironment({
        ...validDevEnv,
        DATABASE_URL: 'mysql://localhost:3306/db',
      }),
    ).toThrow(/DATABASE_URL/);
  });
});
