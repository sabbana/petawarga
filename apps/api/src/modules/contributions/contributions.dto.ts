import { Type } from 'class-transformer';
import {
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export class SubmitProposalDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  baseVersion!: number;

  @IsObject()
  patch!: Record<string, unknown>;

  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsString()
  @MaxLength(240)
  summary?: string | null;
}

export class RejectProposalDto {
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsString()
  @MaxLength(300)
  reason?: string | null;
}
