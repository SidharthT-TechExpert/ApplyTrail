import { UserRole } from '@jobtrack/shared';
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../../common/interfaces/auth-context.interface';
import { AdminService } from './admin.service';
import {
  AdminAuditLogsQueryDto,
  AdminPaginationQueryDto,
  AdminUsersQueryDto,
  UpdateUserStatusDto,
} from './dto/admin.dto';

@ApiTags('Admin Control Plane')
@Roles(UserRole.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Get platform admin overview' })
  getOverview() {
    return this.adminService.getOverview();
  }

  @Get('users')
  @ApiOperation({ summary: 'List user accounts without exposing private notes' })
  listUsers(@Query() query: AdminUsersQueryDto) {
    return this.adminService.listUsers(query);
  }

  @Get('users/:id')
  @ApiOperation({ summary: 'Get user account summary and usage counts' })
  getUserById(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.adminService.getUserById(id);
  }

  @Patch('users/:id/status')
  @ApiOperation({ summary: 'Update user account status (active/inactive/suspended)' })
  updateUserStatus(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.adminService.updateUserStatus(actor.id, id, dto);
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'List administrative and security audit logs' })
  getAuditLogs(@Query() query: AdminAuditLogsQueryDto) {
    return this.adminService.getAuditLogs(query);
  }

  @Get('system/health')
  @ApiOperation({ summary: 'Get live platform dependency health checks' })
  getSystemHealth() {
    return this.adminService.getSystemHealth();
  }

  @Get('queues')
  @ApiOperation({ summary: 'Get BullMQ queue depth and failed job summaries' })
  getQueues() {
    return this.adminService.getQueues();
  }

  @Get('notifications')
  @ApiOperation({ summary: 'List platform notification delivery status logs' })
  getNotificationLogs(@Query() query: AdminPaginationQueryDto) {
    return this.adminService.getNotificationLogs(query);
  }

  @Get('import-export/jobs')
  @ApiOperation({ summary: 'List platform import/export/backup jobs' })
  getImportExportJobs(@Query() query: AdminPaginationQueryDto) {
    return this.adminService.getImportExportJobs(query);
  }

  @Get('config')
  @ApiOperation({ summary: 'Get non-secret platform runtime configuration overview' })
  getConfig() {
    return this.adminService.getConfig();
  }
}
