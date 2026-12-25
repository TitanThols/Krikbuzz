import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateChatMessages1798189912000 implements MigrationInterface {
  name = 'CreateChatMessages1798189912000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "chat_messages" (
        "id"          uuid                     NOT NULL DEFAULT gen_random_uuid(),
        "match_id"    character varying(40)    NOT NULL,
        "user_id"     uuid                     NOT NULL,
        "text"        character varying(280)   NOT NULL,
        "created_at"  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "chat_messages_match_id_fkey" FOREIGN KEY ("match_id")
          REFERENCES "matches" ("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "chat_messages_user_id_fkey" FOREIGN KEY ("user_id")
          REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    // Recent history for one match, newest first.
    await queryRunner.query(
      `CREATE INDEX "chat_messages_match_created_idx" ON "chat_messages" ("match_id", "created_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "chat_messages"`);
  }
}
