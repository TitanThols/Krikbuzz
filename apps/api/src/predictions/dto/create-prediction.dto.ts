import { IsIn, IsInt, Max, Min } from 'class-validator';
import { DEMO_CONFIG } from '../../simulator/demo-script.js';
import { BUCKETS, type Bucket } from '../buckets.js';

/** POST /api/matches/:id/predictions. Numbers must be JSON numbers, not strings. */
export class CreatePredictionDto {
  @IsInt()
  @IsIn([1, 2], { message: 'innings must be 1 or 2' })
  innings: number;

  /** Zero-based, as in ball messages: over 0 is the first over (D-004). */
  @IsInt()
  @Min(0)
  @Max(DEMO_CONFIG.maxOvers - 1)
  over: number;

  @IsIn(BUCKETS, { message: `bucket must be one of: ${BUCKETS.join(', ')}` })
  bucket: Bucket;
}
