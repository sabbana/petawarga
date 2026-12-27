import type { AreaBoundary, AreaKind } from '@petawarga/contracts';
import { IsIn, IsObject, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateIf } from 'class-validator';

const AREA_KINDS: readonly AreaKind[] = ['CUSTOM', 'VILLAGE', 'HAMLET', 'RW', 'RT'];

export class CreateAreaDto {
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsUUID()
  parentId?: string | null;

  @IsIn(AREA_KINDS)
  kind!: AreaKind;

  @IsString()
  @MinLength(1, { message: 'Nama area wajib diisi' })
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsObject()
  boundary?: AreaBoundary | null;
}

export class UpdateAreaDto {
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsUUID()
  parentId?: string | null;

  @IsOptional()
  @IsIn(AREA_KINDS)
  kind?: AreaKind;

  @IsOptional()
  @IsString()
  @MinLength(1, { message: 'Nama area wajib diisi' })
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsObject()
  boundary?: AreaBoundary | null;
}
