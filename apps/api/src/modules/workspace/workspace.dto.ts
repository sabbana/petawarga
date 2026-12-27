import {
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import {
  INVITATION_MAX_TTL_HOURS,
  type InvitableWorkspaceRole,
  type WorkspaceVisibility,
} from '@petawarga/contracts';

export const INVITABLE_ROLES: readonly InvitableWorkspaceRole[] = ['ADMIN', 'EDITOR', 'VIEWER'];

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

  // Phase 2 supports PRIVATE <-> SHARED; COMMUNITY stays rejected (403) until Phase 3.
  @IsOptional()
  @IsIn(['PRIVATE', 'SHARED', 'COMMUNITY'])
  visibility?: WorkspaceVisibility;
}

export class CreateInvitationDto {
  @IsIn(INVITABLE_ROLES)
  role!: InvitableWorkspaceRole;

  @IsOptional()
  @ValidateIf((_obj, value) => value !== null && value !== '')
  @IsEmail()
  @MaxLength(254)
  inviteeEmail?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(INVITATION_MAX_TTL_HOURS)
  expiresInHours?: number;
}

export class AcceptInvitationDto {
  @IsString()
  @MinLength(16)
  @MaxLength(256)
  token!: string;
}

export class UpdateMemberRoleDto {
  @IsIn(INVITABLE_ROLES)
  role!: InvitableWorkspaceRole;
}
