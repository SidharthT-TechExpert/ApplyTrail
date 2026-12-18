import type { AuthUser, UserPreferencesResponse } from '@jobtrack/shared';
import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/interfaces/auth-context.interface';
import { UpdateUserPreferencesDto } from './dto/update-preferences.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UsersService } from './users.service';

@ApiTags('users')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get authenticated user profile' })
  getProfile(@CurrentUser() user: AuthenticatedUser): Promise<AuthUser> {
    return this.usersService.getPublicProfile(user.id);
  }

  @Patch('me')
  @ApiOperation({ summary: 'Update authenticated user profile settings' })
  updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProfileDto,
  ): Promise<AuthUser> {
    return this.usersService.updateProfile(user.id, dto);
  }

  @Get('me/preferences')
  @ApiOperation({
    summary: 'Get authenticated user reminder, timezone, and notification preferences',
  })
  getPreferences(@CurrentUser() user: AuthenticatedUser): Promise<UserPreferencesResponse> {
    return this.usersService.getPreferences(user.id);
  }

  @Patch('me/preferences')
  @ApiOperation({
    summary: 'Update authenticated user reminder, timezone, and notification preferences',
  })
  updatePreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateUserPreferencesDto,
  ): Promise<UserPreferencesResponse> {
    return this.usersService.updatePreferences(user.id, dto);
  }
}
