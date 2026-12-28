import {
  type BuildingClassification,
  MARKER_TRANSFER_MAX_ITEMS,
  type MarkerDuplicateStrategy,
} from '@petawarga/contracts';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsUUID,
  ValidateIf,
} from 'class-validator';
import { BUILDING_CLASSIFICATIONS } from '../buildings/buildings.dto';

export const DUPLICATE_STRATEGIES: readonly MarkerDuplicateStrategy[] = [
  'SKIP_NEARBY',
  'IMPORT_ALL',
];

export class ImportMarkersDto {
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsUUID()
  targetAreaId?: string | null;

  @IsOptional()
  @IsIn(DUPLICATE_STRATEGIES)
  duplicateStrategy?: MarkerDuplicateStrategy;

  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;

  @IsArray()
  @ArrayMaxSize(MARKER_TRANSFER_MAX_ITEMS)
  features!: unknown[];
}

export class CopyMarkersDto {
  @IsUUID()
  targetWorkspaceId!: string;

  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsUUID()
  targetAreaId?: string | null;

  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsUUID()
  sourceAreaId?: string | null;

  @IsOptional()
  @IsIn(BUILDING_CLASSIFICATIONS)
  classification?: BuildingClassification;

  @IsOptional()
  @IsIn(DUPLICATE_STRATEGIES)
  duplicateStrategy?: MarkerDuplicateStrategy;

  @IsOptional()
  @IsBoolean()
  includeResidentialLabels?: boolean;

  @IsOptional()
  @IsBoolean()
  includeNonResidentialLabels?: boolean;

  @IsOptional()
  @IsBoolean()
  includeProfiles?: boolean;

  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;
}
