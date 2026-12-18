import { validateEnvironment } from './env.validation';

export interface AppConfig {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  databaseUrl: string;
  directUrl: string;
  redisUrl: string;
  jwtAccessSecret: string;
  jwtRefreshSecret: string;
  cookieSecret: string;
  appUrl: string;
  apiUrl: string;
  corsOrigins: string[];
  timezone: string;
  publicRegistrationEnabled: boolean;
  email: {
    provider: string;
    apiKey: string;
    from: string;
    smtpHost: string;
    smtpPort: number;
    smtpUser: string;
  };
  vapid: {
    publicKey: string;
    privateKey: string;
    subject: string;
  };
}

export default (): AppConfig => {
  const env = validateEnvironment(process.env);
  const corsOrigins = (env.CORS_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  return {
    nodeEnv: env.NODE_ENV,
    port: env.PORT,
    databaseUrl: env.DATABASE_URL,
    directUrl: env.DIRECT_URL,
    redisUrl: env.REDIS_URL,
    jwtAccessSecret: env.JWT_ACCESS_SECRET.trim(),
    jwtRefreshSecret: env.JWT_REFRESH_SECRET.trim(),
    cookieSecret: env.COOKIE_SECRET.trim(),
    appUrl: env.APP_URL ?? '',
    apiUrl: env.API_URL ?? '',
    corsOrigins,
    timezone: env.TIMEZONE,
    publicRegistrationEnabled: Boolean(env.PUBLIC_REGISTRATION_ENABLED),
    email: {
      provider: env.EMAIL_PROVIDER?.trim() || 'smtp',
      apiKey: env.EMAIL_API_KEY?.trim() || '',
      from: env.EMAIL_FROM?.trim() || 'JobTrack <no-reply@jobtrack.local>',
      smtpHost: env.SMTP_HOST?.trim() || '',
      smtpPort: env.SMTP_PORT ?? 587,
      smtpUser: env.SMTP_USER?.trim() || '',
    },
    vapid: {
      publicKey: env.VAPID_PUBLIC_KEY?.trim() || '',
      privateKey: env.VAPID_PRIVATE_KEY?.trim() || '',
      subject: env.VAPID_SUBJECT?.trim() || 'mailto:owner@jobtrack.local',
    },
  };
};
