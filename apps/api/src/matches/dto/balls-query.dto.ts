import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

/** Largest value a Postgres `integer` column can hold. */
const MAX_SEQ = 2_147_483_647;

export class BallsQueryDto {
  /** Return every ball with seq greater than this. Missing → 0 (the whole history). */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'since must be a non-negative integer' })
  @Min(0, { message: 'since must be a non-negative integer' })
  @Max(MAX_SEQ)
  since: number = 0;
}
