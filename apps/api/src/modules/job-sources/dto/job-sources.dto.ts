import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class CreateJobSourceDto {
  @ApiProperty({ example: 'Company Career Page' })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string;
}
