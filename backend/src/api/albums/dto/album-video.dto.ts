import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { ArrayUnique, IsArray, IsInt, IsNotEmpty, IsOptional, IsString } from "class-validator";
import { MemberResponse } from "src/api/members/dto/member.dto";
import { Trim } from "src/helpers/validation";
import { Member } from "src/models/members/entities/member.entity";

export class AlbumVideoResponse {
	@ApiProperty() id!: number;
	@ApiProperty() albumId!: number;
	@ApiProperty() youtubeId!: string;
	@ApiProperty() url!: string;
	@ApiProperty() embedUrl!: string;
	@ApiProperty({ type: "string", nullable: true }) caption!: string | null;
	@ApiProperty({ type: "integer", nullable: true }) createdById!: number | null;
	@ApiProperty({ type: "string" }) createdAt!: Date | string;
	@ApiProperty({ type: MemberResponse, isArray: true }) members!: Member[];
}

export class AlbumVideoCreateBody {
	@ApiProperty() @Trim() @IsString() @IsNotEmpty() url!: string;
	@ApiPropertyOptional({ type: "string", nullable: true }) @IsOptional() @Trim() @IsString() caption?: string | null;

	@ApiPropertyOptional({ type: "integer", isArray: true })
	@IsOptional()
	@IsArray()
	@ArrayUnique()
	@IsInt({ each: true })
	memberIds?: number[];
}

export class AlbumVideoUpdateBody {
	@ApiPropertyOptional() @IsOptional() @Trim() @IsString() @IsNotEmpty() url?: string;
	@ApiPropertyOptional({ type: "string", nullable: true }) @IsOptional() @Trim() @IsString() caption?: string | null;

	@ApiPropertyOptional({ type: "integer", isArray: true })
	@IsOptional()
	@IsArray()
	@ArrayUnique()
	@IsInt({ each: true })
	memberIds?: number[];
}
