import { CallHandler, ExecutionContext, HttpException, Injectable, Logger, NestInterceptor } from "@nestjs/common";
import { Request, Response } from "express";
import { catchError, Observable, tap, throwError } from "rxjs";
import { Config } from "src/config";
import { sanitizeAuditLogBody } from "src/models/audit-log/helpers/audit-log-body";
import { AuditLogRepository } from "src/models/audit-log/repositories/audit-log.repository";

@Injectable()
export class AuditLogInterceptor implements NestInterceptor {
	private readonly logger = new Logger(AuditLogInterceptor.name);

	constructor(
		private auditLog: AuditLogRepository,
		private config: Config,
	) {}

	intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
		if (context.getType() !== "http") return next.handle();

		const req = context.switchToHttp().getRequest<Request>();
		const res = context.switchToHttp().getResponse<Response>();
		const operation = context.getHandler().name;

		if (!this.isLogged(req.method, operation)) return next.handle();

		const startedAt = Date.now();
		let resultId: number | null = null;
		let error: string | null = null;

		res.once("finish", () => {
			this.auditLog
				.createEntry({
					userId: req.user?.userId ?? res.locals.authenticatedUserId ?? null,
					impersonatorId: req.user?.impersonatorId ?? null,
					operation,
					method: req.method,
					path: req.originalUrl.split("?")[0],
					params: Object.keys(req.params ?? {}).length ? { ...req.params } : null,
					body: this.getBody(req),
					resultId,
					statusCode: res.statusCode,
					error,
					durationMs: Date.now() - startedAt,
					ip: this.getIp(req),
					userAgent: req.headers["user-agent"] ?? null,
				})
				.catch((err) => this.logger.error(`Failed to write audit log entry: ${err.message}`));
		});

		return next.handle().pipe(
			tap((result) => {
				const id = (result as { id?: unknown } | null | undefined)?.id;
				if (typeof id === "number") resultId = id;
			}),
			catchError((err) => {
				error = this.describeError(err);
				return throwError(() => err);
			}),
		);
	}

	private isLogged(method: string, operation: string) {
		const config = this.config.auditLog;
		if (config.excludedOperations.includes(operation)) return false;
		return config.methods.includes(method) || config.includedOperations.includes(operation);
	}

	private getBody(req: Request) {
		const files = [
			...(req.file ? [req.file] : []),
			...(Array.isArray(req.files) ? req.files : Object.values(req.files ?? {}).flat()),
		].map((file) => ({
			name: Buffer.from(file.originalname, "latin1").toString("utf8"),
			size: file.size,
		}));

		const body = {
			...(req.body && typeof req.body === "object" ? req.body : {}),
			...(files.length ? { files } : {}),
		};

		return sanitizeAuditLogBody(body, this.config.auditLog);
	}

	private getIp(req: Request) {
		const forwarded = req.headers["x-forwarded-for"];
		const value = Array.isArray(forwarded) ? forwarded[forwarded.length - 1] : forwarded;
		const ip = value?.split(",").pop()?.trim();
		return ip || req.ip || null;
	}

	private describeError(err: unknown) {
		if (err instanceof HttpException) {
			const response = err.getResponse();
			if (typeof response === "string") return response;
			const message = (response as { message?: unknown }).message;
			if (Array.isArray(message)) return message.join(", ");
			if (typeof message === "string") return message;
			return err.message;
		}
		return err instanceof Error ? err.message : String(err);
	}
}
