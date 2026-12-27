import {
  SHARING_CATEGORIES,
  type SharingCategory,
  type SharingRecordType,
} from '@petawarga/contracts';
import {
  ArrayUnique,
  IsArray,
  IsIn,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export const SHARING_RECORD_TYPES: readonly SharingRecordType[] = [
  'BUILDING',
  'HOUSE',
  'HOUSEHOLD',
  'FAMILY_MEMBER',
  'PHOTO',
];

export const RECORD_TYPE_FOR_CATEGORY: Record<SharingCategory, SharingRecordType> = {
  BUILDING_GEOMETRY: 'BUILDING',
  HOUSE_DETAILS: 'HOUSE',
  HOUSEHOLDS: 'HOUSEHOLD',
  FAMILY_MEMBERS: 'FAMILY_MEMBER',
  PHOTOS: 'PHOTO',
};

export class UpdateSharingPolicyDto {
  @IsArray()
  @ArrayUnique()
  @IsIn(SHARING_CATEGORIES, { each: true })
  allowedCategories!: SharingCategory[];
}

export class CreateSharingGrantDto {
  @IsIn(SHARING_RECORD_TYPES)
  recordType!: SharingRecordType;

  @IsUUID()
  recordId!: string;

  @IsIn(SHARING_CATEGORIES)
  category!: SharingCategory;

  @IsString()
  @MinLength(3, { message: 'Dasar persetujuan wajib diisi (min. 3 karakter)' })
  @MaxLength(160)
  authorizationBasis!: string;
}
