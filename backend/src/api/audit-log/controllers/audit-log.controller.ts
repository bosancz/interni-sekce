import { Controller, Get, Query, Req } from "@nestjs/common";
import { ApiResponse, ApiTags } from "@nestjs/swagger";
import { Request } from "express";
import { AcController, AcLinks } from "src/access-control/access-control-lib";
import { Authenticated } from "src/auth/decorators/authenticated.decorator";
import { Config } from "src/config";
import { AuditLogRepository } from "src/models/audit-log/repositories/audit-log.repository";
import { AuditLogListPermission } from "../acl/audit-log.acl";
import { AuditLogEntryResponse, AuditLogListQuery } from "../dto/audit-log.dto";

@Controller("audit-log")
@Authenticated()
@AcController()
@ApiTags("Audit log")
export class AuditLogController {
	constructor(
		private auditLog: AuditLogRepository,
		private config: Config,
	) {}

	@Get()
	@AcLinks(AuditLogListPermission)
	@ApiResponse({ status: 200, type: AuditLogEntryResponse, isArray: true })
	async listAuditLog(@Req() req: Request, @Query() query: AuditLogListQuery): Promise<AuditLogEntryResponse[]> {
		AuditLogListPermission.canOrThrow(req);

		return this.auditLog.listEntries({
			userId: query.userId,
			operations: query.operations,
			errors: query.errors,
			limit: query.limit ?? this.config.auditLog.defaultLimit,
			offset: query.offset,
		});
	}
}
