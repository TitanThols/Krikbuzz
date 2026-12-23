/** Thrown when a delivery cannot happen in the current match state. */
export class InvalidBallError extends Error {
  override readonly name = 'InvalidBallError';
}
