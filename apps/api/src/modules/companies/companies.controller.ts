import type { CompanySummary } from '@jobtrack/shared';
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/interfaces/auth-context.interface';
import { CompaniesService } from './companies.service';
import { CreateCompanyDto, UpdateCompanyDto } from './dto/companies.dto';

@ApiTags('companies')
@Controller('companies')
export class CompaniesController {
  constructor(private readonly companiesService: CompaniesService) {}

  @Get()
  @ApiOperation({ summary: 'List companies owned by current user' })
  list(@CurrentUser() user: AuthenticatedUser): Promise<CompanySummary[]> {
    return this.companiesService.list(user.id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a company record' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateCompanyDto,
  ): Promise<CompanySummary> {
    return this.companiesService.create(user.id, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a company record owned by current user' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCompanyDto,
  ): Promise<CompanySummary> {
    return this.companiesService.update(user.id, id, dto);
  }
}
