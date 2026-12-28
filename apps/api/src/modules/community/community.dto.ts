import { IsBoolean, IsIn, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';

export class UpdateCommunitySettingsDto {
  @IsBoolean()
  discoverable!: boolean;

  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsString()
  @MaxLength(80)
  regionLabel?: string | null;
}

export class SubmitJoinRequestDto {
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsString()
  @MaxLength(300)
  message?: string | null;
}

export class ApproveJoinRequestDto {
  @IsOptional()
  @IsIn(['VIEWER', 'EDITOR'])
  role?: 'VIEWER' | 'EDITOR';
}
