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
  };
};
