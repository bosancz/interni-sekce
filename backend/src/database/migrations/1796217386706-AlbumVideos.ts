import { MigrationInterface, QueryRunner } from "typeorm";

export class AlbumVideos1796217386706 implements MigrationInterface {
	name = "AlbumVideos1796217386706";

	public async up(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.query(
			`CREATE TABLE "album_videos" ("id" SERIAL NOT NULL, "album_id" integer NOT NULL, "youtube_id" character varying NOT NULL, "caption" text, "created_by_id" integer, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_b1c63e2c2d9a54f189613801a1a" PRIMARY KEY ("id"))`,
		);
		await queryRunner.query(`CREATE INDEX "IDX_album_videos_album_id" ON "album_videos" ("album_id") `);
		await queryRunner.query(
			`CREATE TABLE "album_videos_members" ("album_video_id" integer NOT NULL, "member_id" integer NOT NULL, CONSTRAINT "PK_52f02387258e12d400f32ed980f" PRIMARY KEY ("album_video_id", "member_id"))`,
		);
		await queryRunner.query(
			`CREATE INDEX "IDX_1fa641015a5f5e81b2910b2dd3" ON "album_videos_members" ("album_video_id") `,
		);
		await queryRunner.query(
			`CREATE INDEX "IDX_d73cfce53e84dec1b20c288b4a" ON "album_videos_members" ("member_id") `,
		);
		await queryRunner.query(
			`ALTER TABLE "album_videos" ADD CONSTRAINT "FK_a916a7e74a8f0bed271ad02e7c0" FOREIGN KEY ("album_id") REFERENCES "albums"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
		);
		await queryRunner.query(
			`ALTER TABLE "album_videos" ADD CONSTRAINT "FK_bbee2ce1a887082c44aee663b0f" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE`,
		);
		await queryRunner.query(
			`ALTER TABLE "album_videos_members" ADD CONSTRAINT "FK_1fa641015a5f5e81b2910b2dd3a" FOREIGN KEY ("album_video_id") REFERENCES "album_videos"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
		);
		await queryRunner.query(
			`ALTER TABLE "album_videos_members" ADD CONSTRAINT "FK_d73cfce53e84dec1b20c288b4ad" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
		);
	}

	public async down(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.query(`ALTER TABLE "album_videos_members" DROP CONSTRAINT "FK_d73cfce53e84dec1b20c288b4ad"`);
		await queryRunner.query(`ALTER TABLE "album_videos_members" DROP CONSTRAINT "FK_1fa641015a5f5e81b2910b2dd3a"`);
		await queryRunner.query(`ALTER TABLE "album_videos" DROP CONSTRAINT "FK_bbee2ce1a887082c44aee663b0f"`);
		await queryRunner.query(`ALTER TABLE "album_videos" DROP CONSTRAINT "FK_a916a7e74a8f0bed271ad02e7c0"`);
		await queryRunner.query(`DROP INDEX "public"."IDX_d73cfce53e84dec1b20c288b4a"`);
		await queryRunner.query(`DROP INDEX "public"."IDX_1fa641015a5f5e81b2910b2dd3"`);
		await queryRunner.query(`DROP TABLE "album_videos_members"`);
		await queryRunner.query(`DROP INDEX "public"."IDX_album_videos_album_id"`);
		await queryRunner.query(`DROP TABLE "album_videos"`);
	}
}
