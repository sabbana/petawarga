import type { HoldingRelation } from '@petawarga/contracts';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export const HOLDING_RELATIONS: readonly HoldingRelation[] = [
  'OWNER',
  'TENANT',
  'OTHER',
  'UNKNOWN',
];

export class CreateHouseholdDto {
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsString()
  @MaxLength(160)
  label?: string | null;

  @IsOptional()
  @IsDateString({ strict: true })
  startOn?: string;

  @IsOptional()
  @IsIn(HOLDING_RELATIONS)
  relation?: HoldingRelation;
}

export class UpdateHouseholdDto {
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsString()
  @MaxLength(160)
  label?: string | null;
}

export class EndOccupancyDto {
  @IsOptional()
  @IsDateString({ strict: true })
  endOn?: string;
}

export class MoveHouseholdDto {
  @IsUUID()
  targetHouseId!: string;

  @IsDateString({ strict: true })
  startOn!: string;

  @IsOptional()
  @IsIn(HOLDING_RELATIONS)
  relation?: HoldingRelation;
}

export class CreateFamilyMemberDto {
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsString()
  @MaxLength(120)
  displayName?: string | null;

  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsString()
  @MaxLength(80)
  nickname?: string | null;

  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsString()
  @MaxLength(60)
  relation?: string | null;

  @IsOptional()
  @IsBoolean()
  isHead?: boolean;
}

export class UpdateFamilyMemberDto {
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsString()
  @MaxLength(120)
  displayName?: string | null;

  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsString()
  @MaxLength(80)
  nickname?: string | null;

  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsString()
  @MaxLength(60)
  relation?: string | null;

  @IsOptional()
  @IsBoolean()
  isHead?: boolean;
}
