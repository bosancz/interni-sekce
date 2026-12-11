import { ApiHideProperty } from "@nestjs/swagger";
import { PhotoFace } from "src/models/albums/entities/photo-face.entity";
import { EventAttendee } from "src/models/events/entities/event-attendee.entity";
import { User } from "src/models/users/entities/user.entity";
import {
	Column,
	DeleteDateColumn,
	Entity,
	Index,
	JoinColumn,
	ManyToOne,
	OneToMany,
	OneToOne,
	PrimaryGeneratedColumn,
	VirtualColumn,
} from "typeorm";
import { memberActiveSql, memberGroupIdSql, memberLastGroupIdSql } from "../helpers/group-memberships";
import { GroupMembership } from "./group-membership.entity";
import { Group } from "./group.entity";
import { MemberAchievement } from "./member-achievements.entity";
import { MemberContact } from "./member-contact.entity";
import { MemberTraining } from "./member-training.entity";
import { MembershipPayment } from "./membership-payment.entity";
import { MemberRoles } from "../schema/member-roles";

// FIXME:
export enum MemberRanks {
	"dite" = "dite",
	"instruktor" = "instruktor",
	"vedouci" = "vedouci",
}

export enum HealthSeverity {
	"unknown" = "unknown",
	"low" = "low",
	"medium" = "medium",
	"high" = "high",
}

export interface HealthEntry {
	name: string;
	severity: HealthSeverity;
}

@Entity("members")
export class Member {
	@PrimaryGeneratedColumn()
	id!: number;

	@VirtualColumn({ type: "integer", query: (alias) => memberGroupIdSql(alias) }) groupId!: Group["id"] | null;
	@Column({ type: "varchar", nullable: false }) nickname!: string;
	@Column({ type: "enum", enum: MemberRoles, nullable: false }) role!: MemberRoles;
	@VirtualColumn({ type: "boolean", query: (alias) => memberActiveSql(alias) }) active!: boolean;
	@VirtualColumn({ type: "integer", query: (alias) => memberLastGroupIdSql(alias) }) lastGroupId!: Group["id"] | null;
	@Column({ type: "enum", enum: MemberRanks, nullable: true }) rank?: MemberRanks | null;
	@Column({ type: "varchar", nullable: true }) function?: string | null;
	@Column({ type: "varchar", nullable: true }) firstName?: string | null;
	@Column({ type: "varchar", nullable: true }) lastName?: string | null;

	@Index("IDX_members_search_vector", { synchronize: false })
	@Column({
		type: "tsvector",
		nullable: true,
		select: false,
		asExpression:
			"to_tsvector('simple_unaccent', coalesce(nickname, '') || ' ' || coalesce(first_name, '') || ' ' || coalesce(last_name, '') || ' ' || regexp_replace(regexp_replace(coalesce(mobile, ''), '(?<=[[:digit:]])[[:space:]-]+(?=[[:digit:]])', '', 'g'), '([+]|00)420', '', 'g') || ' ' || translate(coalesce(email, ''), '@._+-', '     '))",
		generatedType: "STORED",
	})
	@ApiHideProperty()
	searchVector?: string;
	@Column({ type: "date", nullable: true }) birthday?: string | null;
	@Column({ type: "varchar", nullable: true }) addressStreet?: string | null;
	@Column({ type: "varchar", nullable: true }) addressStreetNo?: string | null;
	@Column({ type: "varchar", nullable: true }) addressCity?: string | null;
	@Column({ type: "varchar", nullable: true }) addressPostalCode?: string | null;
	@Column({ type: "varchar", nullable: true }) addressCountry?: string | null;
	@Column({ type: "varchar", nullable: true }) mobile?: string | null;
	@Column({ type: "varchar", nullable: true }) email?: string | null;
	@Column({ type: "jsonb", nullable: true }) knownProblems?: HealthEntry[] | null;
	@Column({ type: "jsonb", nullable: true }) allergies?: HealthEntry[] | null;
	@Column({ type: "varchar", nullable: true }) insuranceCardFile?: string | null;
	@Column({ type: "date", nullable: true }) insuranceCardExpiration?: string | null;

	@Column({ type: "integer", nullable: true }) profilePhotoFaceId?: number | null;
	@Column({ type: "timestamp with time zone", nullable: true }) profilePhotoUpdatedAt?: Date | null;

	@ManyToOne(() => PhotoFace, { onDelete: "SET NULL", onUpdate: "CASCADE" })
	@JoinColumn({ name: "profile_photo_face_id" })
	@ApiHideProperty()
	profilePhotoFace?: PhotoFace | null;

	@DeleteDateColumn() deletedAt?: Date;

	@OneToMany(() => GroupMembership, (membership) => membership.member)
	groupMemberships?: GroupMembership[];

	@OneToMany(() => MemberContact, (mb) => mb.member)
	contacts?: MemberContact[];

	// The membership fees this member has paid, one row per season. Read it through
	// isMembershipPaid() (helpers/membership.ts) rather than searching the list here and there.
	@OneToMany(() => MembershipPayment, (payment) => payment.member, { cascade: false })
	membership?: MembershipPayment[];

	@OneToMany(() => MemberAchievement, (mb) => mb.member)
	achievements?: MemberAchievement[];

	@OneToMany(() => MemberTraining, (training) => training.member)
	trainings?: MemberTraining[];

	@OneToMany(() => EventAttendee, (ea) => ea.member)
	eventAttendees?: EventAttendee[];

	@OneToOne(() => User, (user) => user.member)
	user?: User;
}
