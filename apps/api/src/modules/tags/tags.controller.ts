import type { TagSummary } from '@jobtrack/shared';
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/interfaces/auth-context.interface';
import { CreateTagDto } from './dto/tags.dto';
import { TagsService } from './tags.service';

@ApiTags('tags')
@Controller('tags')
export class TagsController {
  constructor(private readonly tagsService: TagsService) {}

  @Get()
  @ApiOperation({ summary: 'List tags owned by current user' })
  list(@CurrentUser() user: AuthenticatedUser): Promise<TagSummary[]> {
    return this.tagsService.list(user.id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a tag' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateTagDto): Promise<TagSummary> {
    return this.tagsService.create(user.id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a tag owned by current user' })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ success: boolean }> {
    return this.tagsService.remove(user.id, id);
  }
}
