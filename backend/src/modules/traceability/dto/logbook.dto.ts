import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Allow } from 'class-validator';

// The domain validator checks these fields together against the locked lot.
export class CreateStepDto {
  @ApiProperty({ format: 'date' })
  @Allow()
  stepDate!: string;

  @ApiProperty({ minLength: 1, maxLength: 100 })
  @Allow()
  title!: string;

  @ApiProperty({ minLength: 1, maxLength: 1000 })
  @Allow()
  body!: string;

  @ApiProperty({
    type: 'array',
    items: { type: 'string', format: 'uuid' },
    minItems: 1,
    maxItems: 10,
    uniqueItems: true,
  })
  @Allow()
  imageIds!: string[];
}

export class UpdateStepDto extends PartialType(CreateStepDto) {}

export class CreateCorrectionDto {
  @ApiProperty({ minLength: 1, maxLength: 1000 })
  @Allow()
  body!: string;
}
