import type {
  BuildingClassification,
  BuildingGeometry,
  BuildingState,
  MappingMethod,
  OperationalStatus,
} from '@petawarga/contracts';
import {
  IsBoolean,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export const BUILDING_STATES: readonly BuildingState[] = ['CANDIDATE', 'REGISTERED', 'IGNORED'];
export const BUILDING_CLASSIFICATIONS: readonly BuildingClassification[] = [
  'UNKNOWN',
  'RESIDENTIAL',
  'COMMERCIAL',
  'RELIGIOUS',
  'PUBLIC_FACILITY',
  'EDUCATION',
  'STORAGE',
  'OTHER',
];
export const MANUAL_MAPPING_METHODS: readonly MappingMethod[] = [
  'MANUAL_POLYGON',
  'MANUAL_MARKER',
];
export const OPERATIONAL_STATUSES: readonly OperationalStatus[] = [
  'UNKNOWN',
  'ACTIVE',
  'TEMPORARILY_CLOSED',
  'UNDER_RENOVATION',
  'INACTIVE',
];

export class CreateBuildingDto {
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsUUID()
  areaId?: string | null;

  @IsIn(BUILDING_CLASSIFICATIONS)
  classification!: BuildingClassification;

  @IsIn(MANUAL_MAPPING_METHODS)
  mappingMethod!: MappingMethod;

  @IsObject()
  geometry!: BuildingGeometry;

  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsString()
  @MaxLength(160)
  label?: string | null;
}

export class UpdateBuildingDto {
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsUUID()
  areaId?: string | null;

  @IsOptional()
  @IsIn(MANUAL_MAPPING_METHODS)
  mappingMethod?: MappingMethod;

  @IsOptional()
  @IsObject()
  geometry?: BuildingGeometry;

  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsString()
  @MaxLength(160)
  label?: string | null;
}

export class ClassifyBuildingDto {
  @IsIn(BUILDING_CLASSIFICATIONS)
  classification!: BuildingClassification;

  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsString()
  @MaxLength(160)
  label?: string | null;

  @IsOptional()
  @IsBoolean()
  confirmArchiveEmptyHouse?: boolean;
}

export class UpsertBuildingProfileDto {
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsString()
  @MaxLength(80)
  categorySubtype?: string | null;

  @IsOptional()
  @IsIn(OPERATIONAL_STATUSES)
  operationalStatus?: OperationalStatus;

  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsString()
  @MaxLength(120)
  operatingHours?: string | null;

  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsString()
  @MaxLength(120)
  contactLabel?: string | null;

  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsString()
  @MaxLength(300)
  shortDescription?: string | null;
}
