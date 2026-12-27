import type { OccupancyStatus } from '@petawarga/contracts';
import { IsIn, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';

export const OCCUPANCY_STATUSES: readonly OccupancyStatus[] = ['UNKNOWN', 'OCCUPIED', 'VACANT'];

export class UpdateHouseDto {
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsString()
  @MaxLength(160)
  label?: string | null;

  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsString()
  @MaxLength(40)
  houseNumber?: string | null;

  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsString()
  @MaxLength(300)
  address?: string | null;

  @IsOptional()
  @IsIn(OCCUPANCY_STATUSES)
  occupancyStatus?: OccupancyStatus;
}
