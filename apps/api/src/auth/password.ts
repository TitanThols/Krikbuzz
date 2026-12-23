import { argon2id, hash, verify } from 'argon2';

/**
 * argon2id with OWASP's minimum recommended parameters: 19 MiB of memory,
 * 2 iterations, 1 lane. The memory cost is what makes GPU brute force expensive.
 * The salt is random per hash and stored inside the encoded string.
 */
const ARGON2_OPTIONS = { type: argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

export function hashPassword(plain: string): Promise<string> {
  return hash(plain, ARGON2_OPTIONS);
}

export function verifyPassword(storedHash: string, plain: string): Promise<boolean> {
  return verify(storedHash, plain);
}
