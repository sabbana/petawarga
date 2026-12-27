import { IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import type { RecognitionStatus } from '@petawarga/contracts';

export const RECOGNITION_STATUSES: RecognitionStatus[] = ['UNKNOWN', 'PARTIAL', 'KNOWN'];

export class UpsertRecognitionDto {
  @IsIn(RECOGNITION_STATUSES)
  status!: RecognitionStatus;

  @IsOptional()
  @IsBoolean()
  isHome?: boolean;
}

export class CreateHouseNoteDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  body!: string;
}

export class UpdateHouseNoteDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  body!: string;
}
