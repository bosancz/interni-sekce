import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { leftJoinUserAuthor } from "src/models/users/helpers/user-author";
import { Repository } from "typeorm";
import { AuditLogEntry } from "../entities/audit-log-entry.entity";

export interface AuditLogListOptions {
	userId?: number;
	operations?: string[];
	errors?: boolean;
	limit: number;
	offset?: number;
}

@Injectable()
export class AuditLogRepository {
	constructor(@InjectRepository(AuditLogEntry) private repository: Repository<AuditLogEntry>) {}

	async createEntry(entry: Omit<AuditLogEntry, "id" | "createdAt" | "user" | "impersonator">) {
		await this.repository.save(this.repository.create(entry));
	}

	async listEntries(options: AuditLogListOptions) {
		const query = this.repository.createQueryBuilder("entry");

		leftJoinUserAuthor(query, "entry.user", "user");
		leftJoinUserAuthor(query, "entry.impersonator", "impersonator");

		if (options.userId !== undefined) {
			query.andWhere("(entry.userId = :userId OR entry.impersonatorId = :userId)", { userId: options.userId });
		}
		if (options.operations?.length) query.andWhere("entry.operation IN (:...operations)", options);
		if (options.errors) query.andWhere("entry.statusCode >= 400");

		return query
			.orderBy("entry.createdAt", "DESC")
			.addOrderBy("entry.id", "DESC")
			.take(options.limit)
			.skip(options.offset ?? 0)
			.getMany();
	}
}
