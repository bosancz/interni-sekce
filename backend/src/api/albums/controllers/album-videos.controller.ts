import {
	Body,
	Controller,
	Delete,
	Get,
	NotFoundException,
	Param,
	ParseIntPipe,
	Patch,
	Post,
	Req,
	UnprocessableEntityException,
} from "@nestjs/common";
import { ApiResponse, ApiTags } from "@nestjs/swagger";
import { Request } from "express";
import { AcController, AcLinks, WithLinks } from "src/access-control/access-control-lib";
import { Authenticated } from "src/auth/decorators/authenticated.decorator";
import { AlbumVideo } from "src/models/albums/entities/album-video.entity";
import { AlbumVideoNotFoundError } from "src/models/albums/errors/album-video.errors";
import { getYoutubeEmbedUrl, getYoutubeVideoUrl, parseYoutubeVideoId } from "src/models/albums/helpers/youtube";
import { AlbumVideosRepository } from "src/models/albums/repositories/album-videos.repository";
import { AlbumsRepository } from "src/models/albums/repositories/albums.repository";
import { MemberNotFoundError } from "src/models/members/errors/member-not-found.error";
import {
	AlbumVideoCreatePermission,
	AlbumVideoDeletePermission,
	AlbumVideoEditPermission,
	AlbumVideosListPermission,
} from "../acl/albums.acl";
import { AlbumVideoCreateBody, AlbumVideoResponse, AlbumVideoUpdateBody } from "../dto/album-video.dto";

@Controller("albums/:albumId/videos")
@Authenticated()
@AcController()
@ApiTags("Photo gallery")
export class AlbumVideosController {
	constructor(
		private albums: AlbumsRepository,
		private albumVideos: AlbumVideosRepository,
	) {}

	@Get()
	@AcLinks(AlbumVideosListPermission)
	@ApiResponse({ status: 200, type: WithLinks(AlbumVideoResponse), isArray: true })
	async listAlbumVideos(
		@Param("albumId", ParseIntPipe) albumId: number,
		@Req() req: Request,
	): Promise<AlbumVideoResponse[]> {
		const album = await this.getAlbum(albumId);

		AlbumVideosListPermission.canOrThrow(req, album);

		const videos = await this.albumVideos.getVideos(album.id);
		return videos.map((video) => this.serialize(video));
	}

	@Post()
	@AcLinks(AlbumVideoCreatePermission)
	@ApiResponse({ status: 201, type: WithLinks(AlbumVideoResponse) })
	async createAlbumVideo(
		@Param("albumId", ParseIntPipe) albumId: number,
		@Req() req: Request,
		@Body() body: AlbumVideoCreateBody,
	): Promise<AlbumVideoResponse> {
		const album = await this.getAlbum(albumId);

		AlbumVideoCreatePermission.canOrThrow(req, album);

		const video = await this.albumVideos
			.createVideo(album.id, req.user?.userId ?? null, {
				youtubeId: this.parseUrl(body.url),
				caption: body.caption || null,
				memberIds: body.memberIds,
			})
			.catch(rethrowAlbumVideoErrors);

		return this.serialize(video);
	}

	@Patch(":videoId")
	@AcLinks(AlbumVideoEditPermission)
	@ApiResponse({ status: 200, type: WithLinks(AlbumVideoResponse) })
	async updateAlbumVideo(
		@Param("albumId", ParseIntPipe) albumId: number,
		@Param("videoId", ParseIntPipe) videoId: number,
		@Req() req: Request,
		@Body() body: AlbumVideoUpdateBody,
	): Promise<AlbumVideoResponse> {
		const video = await this.albumVideos.getVideo(albumId, videoId).catch(rethrowAlbumVideoErrors);

		AlbumVideoEditPermission.canOrThrow(req, this.serialize(video));

		const updated = await this.albumVideos
			.updateVideo(albumId, videoId, {
				youtubeId: body.url !== undefined ? this.parseUrl(body.url) : undefined,
				caption: body.caption !== undefined ? body.caption || null : undefined,
				memberIds: body.memberIds,
			})
			.catch(rethrowAlbumVideoErrors);

		return this.serialize(updated);
	}

	@Delete(":videoId")
	@AcLinks(AlbumVideoDeletePermission)
	@ApiResponse({ status: 204 })
	async deleteAlbumVideo(
		@Param("albumId", ParseIntPipe) albumId: number,
		@Param("videoId", ParseIntPipe) videoId: number,
		@Req() req: Request,
	): Promise<void> {
		const video = await this.albumVideos.getVideo(albumId, videoId).catch(rethrowAlbumVideoErrors);

		AlbumVideoDeletePermission.canOrThrow(req, this.serialize(video));

		await this.albumVideos.deleteVideo(albumId, videoId).catch(rethrowAlbumVideoErrors);
	}

	private async getAlbum(albumId: number) {
		const album = await this.albums.getAlbum(albumId);
		if (!album) throw new NotFoundException();
		return album;
	}

	private parseUrl(url: string): string {
		const youtubeId = parseYoutubeVideoId(url);
		if (!youtubeId) throw new UnprocessableEntityException("Odkaz nevede na video na YouTube.");
		return youtubeId;
	}

	private serialize(video: AlbumVideo): AlbumVideoResponse {
		return {
			id: video.id,
			albumId: video.albumId,
			youtubeId: video.youtubeId,
			url: getYoutubeVideoUrl(video.youtubeId),
			embedUrl: getYoutubeEmbedUrl(video.youtubeId),
			caption: video.caption,
			createdById: video.createdById,
			createdAt: video.createdAt,
			members: video.members ?? [],
		};
	}
}

function rethrowAlbumVideoErrors(err: unknown): never {
	if (err instanceof AlbumVideoNotFoundError) throw new NotFoundException(err.message);
	if (err instanceof MemberNotFoundError) throw new UnprocessableEntityException("Vybraný člověk v databázi není.");
	throw err;
}
