import type {
  AuthConfigResponse,
  AuthResponse,
  CsrfResponse,
  LogoutResponse,
} from '@jobtrack/shared';
import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { CSRF_COOKIE_NAME } from '../../common/guards/csrf.guard';
import type { AuthenticatedUser } from '../../common/interfaces/auth-context.interface';
import {
  clearAuthCookies,
  REFRESH_COOKIE_NAME,
  REFRESH_TOKEN_TTL_SECONDS,
  setAuthCookies,
} from './auth.cookies';
import { AuthService } from './auth.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  private isProduction(): boolean {
    return this.configService.get<string>('nodeEnv') === 'production';
  }

  private extractRequestMeta(req: Request): { ipAddress: string; userAgent: string | null } {
    return {
      ipAddress: req.ip || 'unknown',
      userAgent: req.headers['user-agent'] ?? null,
    };
  }

  @Public()
  @Get('csrf')
  @ApiOperation({ summary: 'Issue a CSRF double-submit token cookie' })
  getCsrf(@Res({ passthrough: true }) res: Response): CsrfResponse {
    const csrfToken = this.authService.generateCsrfToken();
    res.cookie(CSRF_COOKIE_NAME, csrfToken, {
      httpOnly: false,
      secure: this.isProduction(),
      sameSite: 'lax',
      path: '/',
      maxAge: REFRESH_TOKEN_TTL_SECONDS * 1000,
    });
    return { csrfToken };
  }

  @Public()
  @Get('config')
  @ApiOperation({
    summary: 'Return public authentication capabilities (e.g. registration enabled)',
  })
  getConfig(): AuthConfigResponse {
    return this.authService.getAuthConfig();
  }

  @Public()
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register a new user account when public registration is enabled' })
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    const result = await this.authService.register(dto, this.extractRequestMeta(req));
    setAuthCookies(
      res,
      result.accessToken,
      result.refreshToken,
      result.csrfToken,
      this.isProduction(),
    );
    return { user: result.user };
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Authenticate with email and password' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    const result = await this.authService.login(dto, this.extractRequestMeta(req));
    setAuthCookies(
      res,
      result.accessToken,
      result.refreshToken,
      result.csrfToken,
      this.isProduction(),
      dto.rememberMe ?? true,
    );
    return { user: result.user };
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate access and refresh cookies using refresh_token' })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    const result = await this.authService.refresh(refreshToken, this.extractRequestMeta(req));
    setAuthCookies(
      res,
      result.accessToken,
      result.refreshToken,
      result.csrfToken,
      this.isProduction(),
      result.persistent,
    );
    return { user: result.user };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke current session and clear auth cookies' })
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LogoutResponse> {
    const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    await this.authService.logout(user, refreshToken, this.extractRequestMeta(req));
    clearAuthCookies(res, this.isProduction());
    return { success: true };
  }

  @Get('me')
  @ApiOperation({ summary: 'Return current authenticated user' })
  async me(@CurrentUser() user: AuthenticatedUser): Promise<AuthResponse> {
    const profile = await this.authService.me(user.id);
    return { user: profile };
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Change current password and rotate active session' })
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    const result = await this.authService.changePassword(user, dto, this.extractRequestMeta(req));
    setAuthCookies(
      res,
      result.accessToken,
      result.refreshToken,
      result.csrfToken,
      this.isProduction(),
    );
    return { user: result.user };
  }
}
