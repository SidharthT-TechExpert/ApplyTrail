import type { StatusHistoryItem } from '@jobtrack/shared';
import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/interfaces/auth-context.interface';
import { StatusHistoryService } from './status-history.service';

@ApiTags('applications')
@Controller('applications/:id/history')
export class StatusHistoryController {
  constructor(private readonly statusHistoryService: StatusHistoryService) {}

  @Get()
  @ApiOperation({ summary: 'Get permanent chronological status history for an application' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StatusHistoryItem[]> {
    return this.statusHistoryService.listForApplication(user.id, id);
  }
}
