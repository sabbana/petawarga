import type {
  BuildingClassification,
  BuildingGeometry,
  BuildingState,
  MappingMethod,
} from '@petawarga/contracts';
import {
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
}
