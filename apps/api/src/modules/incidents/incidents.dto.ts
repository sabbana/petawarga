import {
  INCIDENT_CATEGORIES,
  INCIDENT_SEVERITIES,
  INCIDENT_SHARE_TTL_HOURS_OPTIONS,
  type IncidentCategory,
  type IncidentGeometry,
  type IncidentSeverity,
  type IncidentShareTtlHours,
} from '@petawarga/contracts';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateIncidentDto {
  @IsOptional()
  @IsString()
  areaId?: string | null;

  @IsIn(INCIDENT_CATEGORIES)
  category!: IncidentCategory;

  @IsOptional()
  @IsIn(INCIDENT_SEVERITIES)
  severity?: IncidentSeverity;

  @IsString()
  @MaxLength(120)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  description?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  waterDepthCm?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(720)
  ttlHours?: number;

  @IsObject()
  geometry!: IncidentGeometry;
}

export class UpdateIncidentDto {
  @IsOptional()
  @IsString()
  areaId?: string | null;

  @IsOptional()
  @IsIn(INCIDENT_CATEGORIES)
  category?: IncidentCategory;

  @IsOptional()
  @IsIn(INCIDENT_SEVERITIES)
  severity?: IncidentSeverity;

  @IsOptional()
  @IsIn(['VERIFIED', 'IN_PROGRESS'])
  status?: 'VERIFIED' | 'IN_PROGRESS';

  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  description?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  waterDepthCm?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(720)
  extendHours?: number;

  @IsOptional()
  @IsObject()
  geometry?: IncidentGeometry;
}

export class SetIncidentPhotoVisibilityDto {
  @IsBoolean()
  publicVisible!: boolean;
}

export class CreateIncidentShareDto {
  @IsOptional()
  @IsString()
  areaId?: string | null;

  @IsOptional()
  @IsIn(INCIDENT_SHARE_TTL_HOURS_OPTIONS)
  ttlHours?: IncidentShareTtlHours;

  @IsOptional()
  @IsBoolean()
  allowPublicSubmissions?: boolean;
}

export class UpdateIncidentShareDto {
  @IsBoolean()
  allowPublicSubmissions!: boolean;
}

export class UpdateNotificationSettingsDto {
  @IsOptional()
  @IsBoolean()
  emailOnIncidentReport?: boolean;

  @IsOptional()
  @IsBoolean()
  telegramEnabled?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  telegramChatId?: string | null;
}

export class SubmitPublicIncidentDto {
  @IsIn(INCIDENT_CATEGORIES)
  category!: IncidentCategory;

  @IsOptional()
  @IsIn(INCIDENT_SEVERITIES)
  severity?: IncidentSeverity;

  @IsString()
  @MaxLength(120)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  waterDepthCm?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  reporterLabel?: string;

  @IsString()
  @MaxLength(32)
  lon!: string;

  @IsString()
  @MaxLength(32)
  lat!: string;

  /** Honeypot anti-bot field; legitimate browsers leave this empty. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  website?: string;
}
