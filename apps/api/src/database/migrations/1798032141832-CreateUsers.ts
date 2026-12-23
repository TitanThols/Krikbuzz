import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUsers1798032141832 implements MigrationInterface {
  name = 'CreateUsers1798032141832';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // gen_random_uuid() is built into Postgres 13+, so no extension is needed.
    await queryRunner.query(`
      CREATE TABLE "users" (
        "id"            uuid                     NOT NULL DEFAULT gen_random_uuid(),
        "email"         character varying(254)   NOT NULL,
        "name"          character varying(80)    NOT NULL,
        "password_hash" text                     NOT NULL,
        "role"          character varying(10)    NOT NULL DEFAULT 'fan',
        "created_at"    TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "users_pkey"       PRIMARY KEY ("id"),
        CONSTRAINT "users_email_key"  UNIQUE ("email"),
        CONSTRAINT "users_role_check" CHECK ("role" IN ('fan', 'admin'))
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "users"`);
  }
}
