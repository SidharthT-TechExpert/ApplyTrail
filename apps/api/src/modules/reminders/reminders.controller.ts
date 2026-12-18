import type { ReminderItem } from '@jobtrack/shared';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/interfaces/auth-context.interface';
import {
  CreateReminderDto,
  ListRemindersQueryDto,
  SnoozeReminderDto,
  UpdateReminderDto,
} from './dto/reminders.dto';
import { RemindersService } from './reminders.service';

@ApiTags('reminders')
@Controller('reminders')
export class RemindersController {
  constructor(private readonly remindersService: RemindersService) {}

  @Get()
  @ApiOperation({ summary: 'List reminders owned by current user' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListRemindersQueryDto,
  ): Promise<ReminderItem[]> {
    return this.remindersService.list(user.id, query);
  }

  @Post()
  @ApiOperation({ summary: 'Create a follow-up or custom reminder' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateReminderDto,
  ): Promise<ReminderItem> {
    return this.remindersService.create(user.id, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update or reschedule a reminder' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReminderDto,
  ): Promise<ReminderItem> {
    return this.remindersService.update(user.id, id, dto);
  }

  @Post(':id/complete')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark a reminder complete and cancel pending queue job' })
  complete(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ReminderItem> {
    return this.remindersService.complete(user.id, id);
  }

  @Post(':id/snooze')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Snooze a reminder and reschedule queue job' })
  snooze(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SnoozeReminderDto,
  ): Promise<ReminderItem> {
    return this.remindersService.snooze(user.id, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a reminder and cancel pending queue job' })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ success: boolean }> {
    return this.remindersService.remove(user.id, id);
  }
}
