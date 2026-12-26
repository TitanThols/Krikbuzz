import { plainToInstance } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotIn,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

/** The value shipped in .env.example. Long enough to pass MinLength, so reject it explicitly. */
const PLACEHOLDER_JWT_SECRET = 'replace-with-a-long-random-string';

/**
 * Every environment variable the API reads, with its rules. ConfigModule calls
 * validateEnv() once at startup: a missing or malformed value stops the app
 * before it serves a single request, instead of failing later at runtime.
 */
export class EnvironmentVariables {
  @IsIn(['development', 'test', 'production'])
  NODE_ENV: 'development' | 'test' | 'production' = 'development';

  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 3000;

  @IsString()
  @Matches(/^postgres(ql)?:\/\//, { message: 'DATABASE_URL must be a postgres:// URL' })
  DATABASE_URL!: string;

  /** HMAC key for signing JWTs. Required: the API refuses to start without it. */
  @IsString()
  @MinLength(32, { message: 'JWT_SECRET must be at least 32 characters' })
  @IsNotIn([PLACEHOLDER_JWT_SECRET], { message: 'JWT_SECRET is still the .env.example placeholder' })
  JWT_SECRET!: string;

  /**
   * Run the demo simulator in this process ("false" in contract tests, which
   * bowl balls by hand). A string, not a boolean: implicit conversion would turn
   * the string "false" into true.
   */
  @IsIn(['true', 'false'])
  SIMULATOR_ENABLED: 'true' | 'false' = 'true';

  /** Milliseconds between demo balls. The contract needs at least one ball every 3 s. */
  @IsInt()
  @Min(50)
  @Max(2900)
  SIMULATOR_TICK_MS: number = 2500;

  /**
   * Optional. With a key, chat messages that pass the local blocklist are also
   * checked by OpenAI's moderation endpoint (free, D-041). Empty means local only.
   */
  @IsOptional()
  @IsString()
  OPENAI_API_KEY: string = '';

  /** Model for AI commentary and Ask the match (cheapest current text model, D-042). */
  @IsString()
  @MinLength(1)
  OPENAI_MODEL: string = 'gpt-6-luna';

  /** Upper bound on one AI text request; past it the feature uses its template. */
  @IsInt()
  @Min(200)
  @Max(10000)
  AI_TIMEOUT_MS: number = 3000;

  /** How long chat waits for OpenAI moderation before falling back to the local result. */
  @IsInt()
  @Min(100)
  @Max(5000)
  MODERATION_TIMEOUT_MS: number = 1500;
}

export function validateEnv(raw: Record<string, unknown>): EnvironmentVariables {
  // Env values are always strings; enableImplicitConversion turns "3000" into 3000
  // based on the property types above.
  const env = plainToInstance(EnvironmentVariables, raw, { enableImplicitConversion: true });
  const errors = validateSync(env, { skipMissingProperties: false });
  if (errors.length > 0) {
    const details = errors.flatMap((e) => Object.values(e.constraints ?? {})).join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return env;
}
