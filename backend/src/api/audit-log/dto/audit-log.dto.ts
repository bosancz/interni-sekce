import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsBoolean, IsInt, IsOptional, IsString, Max, Min } from "class-validator";
import { UserResponse } from "src/api/users/dto/user.dto";
import { StaticConfig } from "src/config";
import { EnsureArray, EnsureBoolean } from "src/helpers/validation";
import { AuditLogEntry } from "src/models/audit-log/entities/audit-log-entry.entity";
import { User } from "src/models/users/entities/user.entity";

export class AuditLogEntryResponse implements AuditLogEntry {
	@ApiProperty() id!: number;
	@ApiProperty() createdAt!: Date;
	@ApiPropertyOptional({ type: "number", nullable: true }) userId!: number | null;
	@ApiPropertyOptional({ type: () => UserResponse, nullable: true }) user?: User | null;
	@ApiPropertyOptional({ type: "number", nullable: true }) impersonatorId!: number | null;
	@ApiPropertyOptional({ type: () => UserResponse, nullable: true }) impersonator?: User | null;
	@ApiProperty() operation!: string;
	@ApiProperty() method!: string;
	@ApiProperty() path!: string;
	@ApiPropertyOptional({ type: "object", additionalProperties: { type: "string" }, nullable: true })
	params!: Record<string, string> | null;
	@ApiPropertyOptional({ type: "object", additionalProperties: true, nullable: true })
	body!: Record<string, unknown> | null;
	@ApiPropertyOptional({ type: "number", nullable: true }) resultId!: number | null;
	@ApiProperty() statusCode!: number;
	@ApiPropertyOptional({ type: "string", nullable: true }) error!: string | null;
	@ApiProperty() durationMs!: number;
	@ApiPropertyOptional({ type: "string", nullable: true }) ip!: string | null;
	@ApiPropertyOptional({ type: "string", nullable: true }) userAgent!: string | null;
}

export class AuditLogListQuery {
	@ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() userId?: number;

	@ApiPropertyOptional({ type: "string", isArray: true })
	@EnsureArray({ split: "," })
	@IsString({ each: true })
	@IsOptional()
	operations?: string[];

	@ApiPropertyOptional() @EnsureBoolean() @IsBoolean() @IsOptional() errors?: boolean;

	@ApiPropertyOptional()
	@IsOptional()
	@Type(() => Number)
	@IsInt()
	@Min(1)
	@Max(StaticConfig.auditLog.maxLimit)
	limit?: number;

	@ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) offset?: number;
}
