import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateMatchesAndBalls1798179240000 implements MigrationInterface {
  name = 'CreateMatchesAndBalls1798179240000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "matches" (
        "id"            character varying(40)    NOT NULL,
        "name"          character varying(120)   NOT NULL,
        "run_number"    integer                  NOT NULL,
        "seed"          integer                  NOT NULL,
        "next_delivery" integer                  NOT NULL,
        "last_seq"      integer                  NOT NULL,
        "state"         jsonb                    NOT NULL,
        "created_at"    TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at"    TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "matches_pkey" PRIMARY KEY ("id")
      )
    `);
    // (match_id, seq) is the primary key, so it is unique and indexed: the
    // replay query "seq > $since ORDER BY seq" is an index range scan.
    await queryRunner.query(`
      CREATE TABLE "balls" (
        "match_id"     character varying(40)    NOT NULL,
        "seq"          integer                  NOT NULL,
        "run_number"   integer                  NOT NULL,
        "innings"      smallint                 NOT NULL,
        "over"         smallint                 NOT NULL,
        "ball_in_over" smallint                 NOT NULL,
        "legal"        boolean                  NOT NULL,
        "total_runs"   smallint                 NOT NULL,
        "is_wicket"    boolean                  NOT NULL,
        "message"      text                     NOT NULL,
        "created_at"   TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "balls_pkey" PRIMARY KEY ("match_id", "seq"),
        CONSTRAINT "balls_match_id_fkey" FOREIGN KEY ("match_id")
          REFERENCES "matches" ("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "balls"`);
    await queryRunner.query(`DROP TABLE "matches"`);
  }
}
