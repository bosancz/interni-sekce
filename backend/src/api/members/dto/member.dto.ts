import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
	IsArray,
	IsBoolean,
	IsEnum,
	IsInt,
	IsNumber,
	IsOptional,
	IsString,
	Max,
	Min,
	ValidateNested,
} from "class-validator";
import { PaginationQuery } from "src/api/helpers/dto";
import { MembershipPaymentStates } from "src/helpers/membership";
import { EnsureArray, EnsureBoolean, Trim } from "src/helpers/validation";
import { MemberAchievementTypes } from "src/models/members/entities/member-achievements.entity";
import { MemberContact } from "src/models/members/entities/member-contact.entity";
import { MembershipPayment } from "src/models/members/entities/membership-payment.entity";
import { HealthEntry, HealthSeverity, Member, MemberRanks } from "src/models/members/entities/member.entity";
import { MemberRoles } from "src/models/members/schema/member-roles";
import { MembershipPaymentResponse } from "./membership-payment.dto";
import { MemberAchievementResponse } from "./member-achievement.dto";
import { MemberTrainingResponse } from "./member-training.dto";
import { GroupMembershipResponse } from "./group-membership.dto";

export class HealthEntryDto implements HealthEntry {
	@ApiProperty({ type: "string" }) @Trim() @IsString() name!: string;
	@ApiProperty({ type: "string", enum: HealthSeverity, enumName: "HealthSeverityEnum" })
	@IsEnum(HealthSeverity)
	severity!: HealthSeverity;
}

export class MemberResponse implements Member {
	@ApiProperty() id!: number;
	@ApiProperty({ type: "integer", nullable: true }) groupId!: number | null;
	@ApiProperty({ type: "string" }) @Trim() nickname!: string;
	@ApiProperty({ type: "string", enum: MemberRoles, enumName: "MemberRolesEnum" }) role!: MemberRoles;
	@ApiProperty({ type: "boolean" }) active!: boolean;
	@ApiProperty({ type: "integer", nullable: true }) lastGroupId!: number | null;
	@ApiPropertyOptional({ type: GroupMembershipResponse, isArray: true })
	groupMemberships?: GroupMembershipResponse[];
	// The fees the member has paid, one per season (see helpers/membership.ts); ask
	// isMembershipPaid() about a year rather than searching the list. Written only through
	// PATCH /members/:id/membership, so no update body carries it.
	@ApiPropertyOptional({ type: MembershipPaymentResponse, isArray: true })
	membership?: MembershipPayment[];

	@ApiPropertyOptional({ type: "string" }) @Trim() function?: string | null;
	@ApiPropertyOptional({ type: "string" }) @Trim() firstName?: string | null;
	@ApiPropertyOptional({ type: "string" }) @Trim() lastName?: string | null;
	@ApiPropertyOptional({ type: "string" }) birthday?: string | null;
	@ApiPropertyOptional({ type: "string" }) @Trim() addressStreet?: string | null;
	@ApiPropertyOptional({ type: "string" }) @Trim() addressStreetNo?: string | null;
	@ApiPropertyOptional({ type: "string" }) @Trim() addressCity?: string | null;
	@ApiPropertyOptional({ type: "string" }) @Trim() addressPostalCode?: string | null;
	@ApiPropertyOptional({ type: "string" }) @Trim() addressCountry?: string | null;
	@ApiPropertyOptional({ type: "string" }) @Trim() mobile?: string | null;
	@ApiPropertyOptional({ type: "string" }) @Trim() email?: string | null;
	@ApiPropertyOptional({ type: "string", enum: MemberRanks, enumName: "MemberRanksEnum" }) rank?: MemberRanks | null;
	@ApiPropertyOptional({ type: HealthEntryDto, isArray: true })
	@IsOptional()
	@IsArray()
	@ValidateNested({ each: true })
	@Type(() => HealthEntryDto)
	knownProblems?: HealthEntryDto[] | null;

	@ApiPropertyOptional({ type: HealthEntryDto, isArray: true })
	@IsOptional()
	@IsArray()
	@ValidateNested({ each: true })
	@Type(() => HealthEntryDto)
	allergies?: HealthEntryDto[] | null;
	@ApiPropertyOptional({ type: "string" }) insuranceCardFile?: string | null;
	@ApiPropertyOptional({ type: "string" }) insuranceCardExpiration?: string | null;

	@ApiPropertyOptional({ type: "integer", nullable: true }) profilePhotoFaceId?: number | null;
	@ApiPropertyOptional({ type: "string", nullable: true }) profilePhotoUpdatedAt?: Date | null;
	@ApiPropertyOptional({ type: () => MemberProfilePhotoResponse, nullable: true })
	profilePhoto?: MemberProfilePhotoResponse | null;

	@ApiPropertyOptional({ type: "string" }) deletedAt?: Date;

	@ApiPropertyOptional()
	contacts?: MemberContact[] | undefined;

	@ApiPropertyOptional({ type: MemberAchievementResponse, isArray: true })
	achievements?: MemberAchievementResponse[] | undefined;

	@ApiPropertyOptional({ type: MemberTrainingResponse, isArray: true })
	trainings?: MemberTrainingResponse[] | undefined;
}

export class MemberCreateBody implements Pick<
	MemberResponse,
	"nickname" | "firstName" | "lastName" | "groupId" | "role"
> {
	@ApiPropertyOptional({ type: "integer", nullable: true })
	@Type(() => Number)
	@IsNumber()
	@IsOptional()
	groupId!: number | null;
	@ApiPropertyOptional() @IsBoolean() @IsOptional() groupActive?: boolean;
	@ApiProperty() @Trim() @IsString() nickname!: string;
	@ApiProperty() @IsString() role!: MemberRoles;
	@ApiProperty() @Trim() @IsString() @IsOptional() firstName!: string | null;
	@ApiProperty() @Trim() @IsString() @IsOptional() lastName!: string | null;
}

export class MemberUpdateBody extends PartialType(
	OmitType(MemberResponse, [
		"contacts",
		"achievements",
		"trainings",
		"id",
		"groupId",
		"active",
		"lastGroupId",
		"groupMemberships",
		"membership",
		"profilePhotoFaceId",
		"profilePhotoUpdatedAt",
		"profilePhoto",
	]),
) {}

export class MembersListQuery extends PaginationQuery {
	@EnsureArray({ split: "," })
	@Type(() => Number, {})
	@IsNumber({}, { each: true })
	@IsOptional()
	groups?: number[];

	@IsString() @IsOptional() search?: string;
	@EnsureArray({ split: "," })
	@IsEnum(MemberRoles, { each: true })
	@IsOptional()
	roles?: MemberRoles[];

	// Filters on the membership of `membershipYear`, not on the whole list.
	@ApiPropertyOptional({
		enum: MembershipPaymentStates,
		enumName: "MembershipPaymentStatesEnum",
		isArray: true,
	})
	@EnsureArray({ split: "," })
	@IsEnum(MembershipPaymentStates, { each: true })
	@IsOptional()
	membership?: MembershipPaymentStates[];

	@EnsureArray({ split: "," })
	@Type(() => Number, {})
	@IsNumber({}, { each: true })
	@IsOptional()
	age?: number[];

	@ApiPropertyOptional({ enum: MemberAchievementTypes, enumName: "MemberAchievementTypesEnum", isArray: true })
	@EnsureArray({ split: "," })
	@IsEnum(MemberAchievementTypes, { each: true })
	@IsOptional()
	achievements?: MemberAchievementTypes[];

	/** Which year the membership filter and the membership sort look at. Defaults to the current one. */
	@ApiPropertyOptional({ type: "number" })
	@Type(() => Number)
	@IsInt()
	@Min(1900)
	@Max(2200)
	@IsOptional()
	membershipYear?: number;

	@EnsureBoolean() @IsOptional() active?: boolean;

	@ApiPropertyOptional({ type: "boolean" })
	@EnsureBoolean()
	@IsOptional()
	noGroup?: boolean;

	/**
	 * Keeps the members who paid the fee of `membershipYear` in the list even when `active` would
	 * drop them — what the treasurer view asks for, so a fee it counts always has a row.
	 */
	@ApiPropertyOptional({ type: "boolean" })
	@EnsureBoolean()
	@IsOptional()
	includeMembershipPaid?: boolean;

	@ApiPropertyOptional({ type: "boolean" })
	@EnsureBoolean()
	@IsOptional()
	contacts?: boolean;

	@ApiPropertyOptional({ type: "boolean" })
	@EnsureBoolean()
	@IsOptional()
	badges?: boolean;
}

export class MemberProfilePhotoResponse {
	@ApiProperty() faceId!: number;
	@ApiProperty() photoId!: number;
	@ApiProperty() albumId!: number;
}

export class MemberProfilePhotoBody {
	@ApiProperty({ type: "integer" }) @IsInt() faceId!: number;
}

export class MemberPhotosQuery {
	@ApiPropertyOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) @IsOptional() limit?: number;
	@ApiPropertyOptional() @Type(() => Number) @IsInt() @Min(0) @IsOptional() offset?: number;
	@ApiPropertyOptional() @Type(() => Number) @IsInt() @Min(0) @IsOptional() notifiedAt?: number;
}
