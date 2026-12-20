import { Permission } from "src/access-control/schema/route-acl";
import { RootResponse } from "src/api/root/dto/root-response";
import { AuditLogEntryResponse } from "../dto/audit-log.dto";

export const AuditLogListPermission = new Permission<void>({
	linkTo: RootResponse,
	contains: AuditLogEntryResponse,
	allowed: {
		admin: true,
	},
});
