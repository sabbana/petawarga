import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import type { WorkspaceVisibility } from '@petawarga/contracts';

export class CreateWorkspaceDto {
  @IsString()
  @MinLength(1, { message: 'Nama ruang kerja wajib diisi' })
  @MaxLength(120)
  name!: string;
}

export class UpdateWorkspaceDto {
  @IsOptional()
  @IsString()
  @MinLength(1, { message: 'Nama ruang kerja wajib diisi' })
  @MaxLength(120)
  name?: string;

  // Accepted only so Phase 1 can explicitly reject transitions away from PRIVATE (403).
  @IsOptional()
  @IsIn(['PRIVATE', 'SHARED', 'COMMUNITY'])
  visibility?: WorkspaceVisibility;
}
