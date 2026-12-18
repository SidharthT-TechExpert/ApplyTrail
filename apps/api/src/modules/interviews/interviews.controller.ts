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
  CreateInterviewDto,
  ListInterviewsQueryDto,
  UpdateInterviewDto,
} from './dto/interviews.dto';
import { InterviewsService } from './interviews.service';

@ApiTags('Interviews')
@Controller('interviews')
export class InterviewsController {
  constructor(private readonly interviewsService: InterviewsService) {}

  @Get()
  @ApiOperation({ summary: 'List interviews owned by the current user' })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: ListInterviewsQueryDto) {
    return this.interviewsService.list(user.id, query);
  }

  @Post()
  @ApiOperation({ summary: 'Schedule a new interview round for an application' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateInterviewDto) {
    return this.interviewsService.create(user.id, dto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a single interview round' })
  getById(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.interviewsService.getById(user.id, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update an interview round and reschedule reminders' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateInterviewDto,
  ) {
    return this.interviewsService.update(user.id, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an interview round and cancel pending reminders' })
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    await this.interviewsService.remove(user.id, id);
  }
}
