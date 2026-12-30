import { IsBoolean } from 'class-validator';

export class SetPhotoVisibilityDto {
  @IsBoolean()
  publicVisible!: boolean;
}
