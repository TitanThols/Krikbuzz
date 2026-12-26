import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateBallCommentary1798292425000 implements MigrationInterface {
  name = 'CreateBallCommentary1798292425000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "ball_commentary" (
        "match_id"    character varying(40)    NOT NULL,
        "seq"         integer                  NOT NULL,
        "facts_hash"  character(64)            NOT NULL,
        "text"        character varying(300)   NOT NULL,
        "source"      character varying(10)    NOT NULL,
        "created_at"  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "ball_commentary_pkey" PRIMARY KEY ("match_id", "seq"),
        CONSTRAINT "ball_commentary_source_check" CHECK ("source" IN ('llm', 'template')),
        CONSTRAINT "ball_commentary_ball_fkey" FOREIGN KEY ("match_id", "seq")
          REFERENCES "balls" ("match_id", "seq") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    // The cache lookup: "has the model already written a line for these facts?"
    await queryRunner.query(
      `CREATE INDEX "ball_commentary_cache_idx" ON "ball_commentary" ("facts_hash") WHERE "source" = 'llm'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "ball_commentary"`);
  }
}
