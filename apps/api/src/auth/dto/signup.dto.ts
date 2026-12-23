import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/**
 * Signup body. Only these three fields survive: the global ValidationPipe strips
 * anything else (including a smuggled "role"), so signup can only create fans.
 */
export class SignupDto {
  // Normalise so "Fan@Example.com " and "fan@example.com" are the same account.
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  @MaxLength(254)
  email: string;

  // Upper bound stops someone sending megabytes for argon2 to chew on.
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name: string;
}
