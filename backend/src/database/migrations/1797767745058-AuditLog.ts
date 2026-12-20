import { MigrationInterface, QueryRunner } from "typeorm";

export class AuditLog1797767745058 implements MigrationInterface {
	name = "AuditLog1797767745058";

	public async up(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.query(
			`CREATE TABLE "audit_log" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "user_id" integer, "impersonator_id" integer, "operation" character varying NOT NULL, "method" character varying NOT NULL, "path" character varying NOT NULL, "params" jsonb, "body" jsonb, "result_id" integer, "status_code" integer NOT NULL, "error" text, "duration_ms" integer NOT NULL, "ip" character varying, "user_agent" text, CONSTRAINT "PK_07fefa57f7f5ab8fc3f52b3ed0b" PRIMARY KEY ("id"))`,
		);
		await queryRunner.query(
			`CREATE INDEX "IDX_5b6851a256fece079d3a14edda" ON "audit_log" ("operation", "created_at") `,
		);
		await queryRunner.query(
			`CREATE INDEX "IDX_f94710726106bed3c23f4619ae" ON "audit_log" ("user_id", "created_at") `,
		);
		await queryRunner.query(`CREATE INDEX "IDX_2ad7930a7c2af80585c8c1b770" ON "audit_log" ("created_at") `);
		await queryRunner.query(
			`ALTER TABLE "audit_log" ADD CONSTRAINT "FK_cb11bd5b662431ea0ac455a27d7" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE`,
		);
		await queryRunner.query(
			`ALTER TABLE "audit_log" ADD CONSTRAINT "FK_cac62d1970dee96259e7499baa1" FOREIGN KEY ("impersonator_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE`,
		);
	}

	public async down(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.query(`ALTER TABLE "audit_log" DROP CONSTRAINT "FK_cac62d1970dee96259e7499baa1"`);
		await queryRunner.query(`ALTER TABLE "audit_log" DROP CONSTRAINT "FK_cb11bd5b662431ea0ac455a27d7"`);
		await queryRunner.query(`DROP INDEX "public"."IDX_2ad7930a7c2af80585c8c1b770"`);
		await queryRunner.query(`DROP INDEX "public"."IDX_f94710726106bed3c23f4619ae"`);
		await queryRunner.query(`DROP INDEX "public"."IDX_5b6851a256fece079d3a14edda"`);
		await queryRunner.query(`DROP TABLE "audit_log"`);
	}
}
