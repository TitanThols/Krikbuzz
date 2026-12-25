import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePredictions1798188910000 implements MigrationInterface {
  name = 'CreatePredictions1798188910000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "predictions" (
        "id"          uuid                     NOT NULL DEFAULT gen_random_uuid(),
        "user_id"     uuid                     NOT NULL,
        "match_id"    character varying(40)    NOT NULL,
        "run_number"  integer                  NOT NULL,
        "innings"     smallint                 NOT NULL,
        "over"        smallint                 NOT NULL,
        "bucket"      character varying(5)     NOT NULL,
        "status"      character varying(10)    NOT NULL DEFAULT 'pending',
        "points"      smallint,
        "over_runs"   smallint,
        "created_at"  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "settled_at"  TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "predictions_pkey" PRIMARY KEY ("id"),
        -- One prediction per fan per over per demo run.
        CONSTRAINT "predictions_user_over_key" UNIQUE ("user_id", "match_id", "run_number", "innings", "over"),
        CONSTRAINT "predictions_bucket_check" CHECK ("bucket" IN ('0-5', '6-10', '11+')),
        CONSTRAINT "predictions_status_check" CHECK ("status" IN ('pending', 'scored', 'void')),
        CONSTRAINT "predictions_user_id_fkey" FOREIGN KEY ("user_id")
          REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "predictions_match_id_fkey" FOREIGN KEY ("match_id")
          REFERENCES "matches" ("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    // Settling an over touches only its pending predictions: a small partial index.
    await queryRunner.query(`
      CREATE INDEX "predictions_pending_idx" ON "predictions" ("match_id", "run_number", "innings", "over")
      WHERE "status" = 'pending'
    `);
    // The leaderboard sums scored predictions per fan for one match.
    await queryRunner.query(`
      CREATE INDEX "predictions_leaderboard_idx" ON "predictions" ("match_id", "user_id")
      WHERE "status" = 'scored'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "predictions"`);
  }
}
