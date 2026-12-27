import { PUBLIC_SHARE_TTL_DAYS_OPTIONS, type PublicShareTtlDays } from '@petawarga/contracts';
import { IsIn, IsOptional } from 'class-validator';

export class CreatePublicShareDto {
  @IsOptional()
  @IsIn(PUBLIC_SHARE_TTL_DAYS_OPTIONS)
  ttlDays?: PublicShareTtlDays;
}
