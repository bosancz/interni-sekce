import { Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { AuditLogModelModule } from "src/models/audit-log/audit-log-model.module";
import { AuditLogController } from "./controllers/audit-log.controller";
import { AuditLogInterceptor } from "./interceptors/audit-log.interceptor";

@Module({
	imports: [AuditLogModelModule],
	controllers: [AuditLogController],
	providers: [{ provide: APP_INTERCEPTOR, useClass: AuditLogInterceptor }],
})
export class AuditLogModule {}
