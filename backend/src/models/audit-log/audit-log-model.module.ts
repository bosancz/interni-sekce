import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AuditLogEntry } from "./entities/audit-log-entry.entity";
import { AuditLogRepository } from "./repositories/audit-log.repository";

@Module({
	imports: [TypeOrmModule.forFeature([AuditLogEntry])],
	providers: [AuditLogRepository],
	exports: [AuditLogRepository],
})
export class AuditLogModelModule {}
