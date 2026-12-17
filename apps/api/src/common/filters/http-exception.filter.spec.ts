import { BadRequestException, HttpStatus, type ArgumentsHost } from '@nestjs/common';
import { HttpExceptionFilter } from './http-exception.filter';

describe('HttpExceptionFilter', () => {
  it('formats HttpException into ApiErrorResponse', () => {
    const filter = new HttpExceptionFilter();
    const json = jest.fn();
    const status = jest.fn(() => ({ json }));
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => ({ method: 'POST', url: '/api/v1/auth/login' }),
      }),
    } as unknown as ArgumentsHost;

    filter.catch(new BadRequestException(['email must be an email']), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        message: ['email must be an email'],
        path: '/api/v1/auth/login',
      }),
    );
  });

  it('sanitizes unexpected errors without leaking DB strings or stack traces', () => {
    const filter = new HttpExceptionFilter();
    const json = jest.fn();
    const status = jest.fn(() => ({ json }));
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => ({ method: 'GET', url: '/api/v1/applications' }),
      }),
    } as unknown as ArgumentsHost;

    filter.catch(new Error('postgres://user:secret@neon.tech/db failed'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    const payload = json.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(payload.message).toBe('An unexpected error occurred');
    expect(JSON.stringify(payload)).not.toContain('postgres://');
    expect(JSON.stringify(payload)).not.toContain('secret');
  });
});
