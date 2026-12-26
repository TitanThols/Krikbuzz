import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { tidyChatText } from '../../chat/dto/send-chat.dto.js';

export const QUESTION_MAX_LENGTH = 200;

export class AskDto {
  @Transform(({ value }) => tidyChatText(value))
  @IsString()
  @IsNotEmpty({ message: 'question must not be empty' })
  @MaxLength(QUESTION_MAX_LENGTH, { message: `question must be at most ${QUESTION_MAX_LENGTH} characters` })
  question: string;
}
