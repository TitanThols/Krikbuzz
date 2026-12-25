import { IsIn, IsOptional } from 'class-validator';

export const SIMULATE_ACTIONS = ['ball', 'new-run'] as const;
export type SimulateAction = (typeof SIMULATE_ACTIONS)[number];

/**
 * POST /api/matches/:id/simulate body (D-008). Both actions keep the demo live:
 * - "ball" (default, or no body): bowl the next delivery now.
 * - "new-run": end the current loop and start the next seed.
 */
export class SimulateDto {
  @IsOptional()
  @IsIn(SIMULATE_ACTIONS, { message: `action must be one of: ${SIMULATE_ACTIONS.join(', ')}` })
  action: SimulateAction = 'ball';
}
