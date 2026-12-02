import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Member } from "src/models/members/entities/member.entity";
import { MemberNotFoundError } from "src/models/members/errors/member-not-found.error";
import { In, Repository } from "typeorm";
import { AlbumVideo } from "../entities/album-video.entity";
import { AlbumVideoNotFoundError } from "../errors/album-video.errors";

export interface AlbumVideoData {
	youtubeId?: string;
	caption?: string | null;
	memberIds?: number[];
}

@Injectable()
export class AlbumVideosRepository {
	constructor(
		@InjectRepository(AlbumVideo) private repository: Repository<AlbumVideo>,
		@InjectRepository(Member) private members: Repository<Member>,
	) {}

	async getVideos(albumId: number, options: { members?: boolean } = {}): Promise<AlbumVideo[]> {
		const videos = await this.repository.find({
			where: { albumId },
			relations: { members: options.members ?? true },
			order: { createdAt: "ASC", id: "ASC" },
		});
		return videos.map((video) => this.sortMembers(video));
	}

	async getVideo(albumId: number, videoId: number): Promise<AlbumVideo> {
		const video = await this.repository.findOne({ where: { id: videoId, albumId }, relations: { members: true } });
		if (!video) throw new AlbumVideoNotFoundError(videoId);
		return this.sortMembers(video);
	}

	async createVideo(albumId: number, createdById: number | null, data: AlbumVideoData & { youtubeId: string }) {
		const members = await this.findMembers(data.memberIds ?? []);
		const saved = await this.repository.save({
			albumId,
			createdById,
			youtubeId: data.youtubeId,
			caption: data.caption ?? null,
			members,
		});
		return this.getVideo(albumId, saved.id);
	}

	async updateVideo(albumId: number, videoId: number, data: AlbumVideoData) {
		const video = await this.getVideo(albumId, videoId);

		if (data.youtubeId !== undefined) video.youtubeId = data.youtubeId;
		if (data.caption !== undefined) video.caption = data.caption;
		if (data.memberIds !== undefined) video.members = await this.findMembers(data.memberIds);

		await this.repository.save(video);
		return this.getVideo(albumId, videoId);
	}

	async deleteVideo(albumId: number, videoId: number) {
		const result = await this.repository.delete({ id: videoId, albumId });
		if (!result.affected) throw new AlbumVideoNotFoundError(videoId);
	}

	private async findMembers(memberIds: number[]): Promise<Member[]> {
		const ids = [...new Set(memberIds)];
		if (!ids.length) return [];

		const members = await this.members.find({ where: { id: In(ids) } });
		const missing = ids.find((id) => !members.some((member) => member.id === id));
		if (missing !== undefined) throw new MemberNotFoundError(missing);

		return members;
	}

	private sortMembers(video: AlbumVideo): AlbumVideo {
		video.members?.sort((a, b) => a.nickname.localeCompare(b.nickname, "cs"));
		return video;
	}
}
