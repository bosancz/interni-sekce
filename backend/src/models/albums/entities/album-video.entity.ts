import { ApiHideProperty } from "@nestjs/swagger";
import { Member } from "src/models/members/entities/member.entity";
import { User } from "src/models/users/entities/user.entity";
import {
	Column,
	CreateDateColumn,
	Entity,
	Index,
	JoinColumn,
	JoinTable,
	ManyToMany,
	ManyToOne,
	PrimaryGeneratedColumn,
} from "typeorm";
import { Album } from "./album.entity";

@Entity("album_videos")
export class AlbumVideo {
	@PrimaryGeneratedColumn()
	id!: number;

	@Column({ type: "integer" })
	@Index("IDX_album_videos_album_id")
	albumId!: number;

	@ManyToOne(() => Album, { onDelete: "CASCADE", onUpdate: "CASCADE" })
	@JoinColumn({ name: "album_id" })
	@ApiHideProperty()
	album?: Album;

	@Column({ type: "varchar" }) youtubeId!: string;
	@Column({ type: "text", nullable: true }) caption!: string | null;

	@Column({ type: "integer", nullable: true }) createdById!: number | null;

	@ManyToOne(() => User, { onDelete: "SET NULL", onUpdate: "CASCADE" })
	@JoinColumn({ name: "created_by_id" })
	@ApiHideProperty()
	createdBy?: User | null;

	@CreateDateColumn({ type: "timestamp with time zone" }) createdAt!: Date;

	@ManyToMany(() => Member)
	@JoinTable({
		name: "album_videos_members",
		joinColumn: { name: "album_video_id", referencedColumnName: "id" },
		inverseJoinColumn: { name: "member_id", referencedColumnName: "id" },
	})
	members?: Member[];
}
