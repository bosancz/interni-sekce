import { MigrationInterface, QueryRunner } from "typeorm";

export class BackupScheduleSettings1796214734050 implements MigrationInterface {
	name = "BackupScheduleSettings1796214734050";

	public async up(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.query(`ALTER TABLE "backup_schedule" ADD "settings" jsonb`);
	}

	public async down(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.query(`ALTER TABLE "backup_schedule" DROP COLUMN "settings"`);
	}
}
