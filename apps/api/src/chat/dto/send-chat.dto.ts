import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { CHAT_MAX_LENGTH } from '../chat-message.entity.js';

/**
 * Plain text, one line: control characters (including newlines) become spaces,
 * runs of whitespace collapse, ends are trimmed. Length is checked afterwards.
 */
export function tidyChatText(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  return value
    .replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export class SendChatDto {
  @Transform(({ value }) => tidyChatText(value))
  @IsString()
  @IsNotEmpty({ message: 'text must not be empty' })
  @MaxLength(CHAT_MAX_LENGTH, { message: `text must be at most ${CHAT_MAX_LENGTH} characters` })
  text: string;
}
