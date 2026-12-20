import { User } from "src/models/users/entities/user.entity";
import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";

@Entity("audit_log")
@Index(["createdAt"])
@Index(["userId", "createdAt"])
@Index(["operation", "createdAt"])
export class AuditLogEntry {
	@PrimaryGeneratedColumn() id!: number;

	@CreateDateColumn({ type: "timestamp with time zone" }) createdAt!: Date;

	@Column({ type: "int", nullable: true }) userId!: number | null;

	@ManyToOne(() => User, { onDelete: "SET NULL", onUpdate: "CASCADE" })
	@JoinColumn({ name: "user_id" })
	user?: User | null;

	@Column({ type: "int", nullable: true }) impersonatorId!: number | null;

	@ManyToOne(() => User, { onDelete: "SET NULL", onUpdate: "CASCADE" })
	@JoinColumn({ name: "impersonator_id" })
	impersonator?: User | null;

	@Column({ type: "varchar" }) operation!: string;

	@Column({ type: "varchar" }) method!: string;

	@Column({ type: "varchar" }) path!: string;

	@Column({ type: "jsonb", nullable: true }) params!: Record<string, string> | null;

	@Column({ type: "jsonb", nullable: true }) body!: Record<string, unknown> | null;

	@Column({ type: "int", nullable: true }) resultId!: number | null;

	@Column({ type: "int" }) statusCode!: number;

	@Column({ type: "text", nullable: true }) error!: string | null;

	@Column({ type: "int" }) durationMs!: number;

	@Column({ type: "varchar", nullable: true }) ip!: string | null;

	@Column({ type: "text", nullable: true }) userAgent!: string | null;
}
