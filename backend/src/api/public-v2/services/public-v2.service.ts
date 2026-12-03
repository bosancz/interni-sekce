import { AlbumVideosRepository } from "src/models/albums/repositories/album-videos.repository";
import { getYoutubeEmbedUrl, getYoutubeVideoUrl } from "src/models/albums/helpers/youtube";
import { Injectable, NotFoundException } from "@nestjs/common";
import { join } from "path";
import { Config } from "src/config";
import { PhotoSizes } from "src/api/albums/dto/photo.dto";
import { Album, AlbumStatus } from "src/models/albums/entities/album.entity";
import { Photo } from "src/models/albums/entities/photo.entity";
import { FaceEmotion } from "src/models/albums/schema/detected-faces";
import { getAlbumChroniclePath } from "src/models/albums/helpers/album-chronicle";
import { AlbumsRepository } from "src/models/albums/repositories/albums.repository";
import { PhotosRepository } from "src/models/albums/repositories/photos.repository";
import { PhotosFilesService } from "src/models/albums/services/photos-files.service";
import { Event, EventKinds, EventStates } from "src/models/events/entities/event.entity";
import { EventsRepository } from "src/models/events/repositories/events.repository";
import { FilesService } from "src/models/files/services/files.service";
import { BoardMembersRepository } from "src/models/members/repositories/board-members.repository";
import { GroupsRepository } from "src/models/members/repositories/groups.repository";
import { MemberRoles } from "src/models/members/schema/member-roles";
import { DataSource } from "typeorm";

@Injectable()
export class PublicV2Service {
	constructor(
		private readonly config: Config,
		private readonly dataSource: DataSource,
		private readonly events: EventsRepository,
		private readonly albums: AlbumsRepository,
		private readonly albumVideos: AlbumVideosRepository,
		private readonly photos: PhotosRepository,
		private readonly photosFiles: PhotosFilesService,
		private readonly files: FilesService,
		private readonly groups: GroupsRepository,
		private readonly boardMembers: BoardMembersRepository,
	) {}

	private get baseUrl() {
		return `${this.config.app.baseUrl}/api/public/v2`;
	}

	async getProgram(options: { limit?: number; dateFrom?: string; dateTill?: string }) {
		const [events, groups] = await Promise.all([this.events.getPublicProgram(options), this.groups.getGroups()]);
		const groupNames = new Map(groups.map((group) => [group.id, group.shortName]));

		return events.map((event) => ({
			id: event.id,
			status: event.status,
			name: event.name,
			type: event.type,
			description: event.description,
			dateFrom: event.dateFrom,
			dateTill: event.dateTill,
			timeFrom: event.timeFrom,
			timeTill: event.timeTill,
			meetingStart: event.meetingPlaceStart,
			meetingEnd: event.meetingPlaceEnd,
			publishedAt: event.publishedAt,
			cancelledAt: event.cancelledAt,
			groups: this.groupNames(event, groupNames),
			leadersEvent: event.leadersEvent,
			leaders: (event.leaders ?? []).map((member) => ({
				id: member.id,
				nickname: member.nickname,
				mobile: member.mobile ?? null,
			})),
			registrationUrl: event.hasRegistration ? `${this.baseUrl}/program/${event.id}/registration` : null,
		}));
	}

	async getRegistrationFile(eventId: number): Promise<{ path: string; filename: string }> {
		const event = await this.events.getEvent(eventId);
		const visible = event?.status === EventStates.public || event?.status === EventStates.cancelled;
		if (!event || !visible || !event.hasRegistration) throw new NotFoundException();

		const folder = join(this.config.fs.eventsDir, event.srcId ?? String(event.id));

		let matches: string[];
		try {
			matches = await this.files.getFilesByPrefx(folder, "prihlaska");
			if (matches.length === 0) matches = await this.files.getFilesByPrefx(folder, "registration");
		} catch {
			throw new NotFoundException("Registration not found");
		}
		if (matches.length !== 1) throw new NotFoundException("Registration not found");

		return { path: join(folder, matches[0]), filename: matches[0] };
	}

	async getGallery(options: {
		sort?: "dateFrom" | "publishedAt";
		limit?: number;
		offset?: number;
		previewPhotos?: number;
	}) {
		const sort = options.sort === "publishedAt" ? `"publishedAt"` : `"dateFrom"`;
		const version = (alias: string) =>
			`CASE WHEN ${alias}.rotation = 0 THEN '' ELSE '?r=' || ${alias}.rotation END`;
		const photoJson = (alias: string) => `json_build_object(
			'id', ${alias}.id,
			'width', ${alias}.width,
			'height', ${alias}.height,
			'bg', ${alias}.bg,
			'urls', json_build_object(
				'small', $3::text || '/photos/' || ${alias}.id || '/small' || ${version(alias)},
				'big', $3::text || '/photos/' || ${alias}.id || '/big' || ${version(alias)},
				'original', $3::text || '/photos/' || ${alias}.id || '/original' || ${version(alias)}
			)
		)`;
		const happyFace = (condition: string) => `EXISTS (
			SELECT 1 FROM photo_faces f
			LEFT JOIN members m ON m.id = f.member_id AND m.deleted_at IS NULL
			WHERE f.photo_id = pp.id AND f.emotion = $5 AND ${condition}
		)`;
		const childCondition = `(m.birthday IS NOT NULL AND m.birthday + make_interval(years => $6) > a.date_from)
			OR (m.birthday IS NULL AND m.role = $7)`;
		const previewPhotos = options.previewPhotos
			? `,
				COALESCE((
					SELECT json_agg(${photoJson("pp")} ORDER BY pp.priority, pp.random)
					FROM (
						SELECT pp.id, pp.width, pp.height, pp.bg, pp.rotation,
							CASE WHEN ${happyFace(`(f.member_id IS NULL OR ${childCondition})`)} THEN 0
								WHEN ${happyFace("m.role = $8")} THEN 1
								ELSE 2 END AS priority,
							random() AS random
						FROM photos pp
						WHERE pp.album_id = a.id AND pp.deleted_at IS NULL AND pp.id IS DISTINCT FROM p.id
						ORDER BY priority, random
						LIMIT $4
					) pp
				), '[]'::json) AS "previewPhotos"`
			: "";
		const params: unknown[] = [options.limit ?? null, options.offset ?? 0, this.baseUrl];
		if (options.previewPhotos) {
			params.push(
				options.previewPhotos,
				FaceEmotion.happy,
				this.config.statistics.childAgeLimit,
				MemberRoles.dite,
				MemberRoles.vedouci,
			);
		}

		return this.dataSource.query(
			`SELECT a.id AS "albumId",
				a.name AS "name",
				a.date_from::text AS "dateFrom",
				a.date_till::text AS "dateTill",
				a.date_published AS "publishedAt",
				COALESCE(btrim(a.description), '') <> '' AS "summary",
				a.chronicle_file_name IS NOT NULL AS "chronicle",
				CASE WHEN p.id IS NULL THEN NULL ELSE ${photoJson("p")} END AS "photo"${previewPhotos}
			FROM albums a
			LEFT JOIN LATERAL (
				SELECT id, bg, width, height, rotation FROM photos
				WHERE album_id = a.id AND deleted_at IS NULL
				ORDER BY title_photo DESC, "order" ASC NULLS LAST, "timestamp" ASC
				LIMIT 1
			) p ON true
			WHERE a.status = 'public' AND a.deleted_at IS NULL
			ORDER BY ${sort} DESC NULLS LAST, a.id DESC
			LIMIT $1 OFFSET $2`,
			params,
		);
	}

	async getGalleryStats(): Promise<{ albums: number; photos: number }> {
		const [row] = await this.dataSource.query(
			`SELECT COUNT(DISTINCT a.id)::int AS "albums", COUNT(p.id)::int AS "photos"
			FROM albums a
			LEFT JOIN photos p ON p.album_id = a.id AND p.deleted_at IS NULL
			WHERE a.status = 'public' AND a.deleted_at IS NULL`,
		);
		return row;
	}

	async getRecentAlbums(limit?: number) {
		const { defaultLimit, maxLimit } = this.config.publicApi.recentAlbums;
		const albums = await this.albums.getAlbums({
			status: [AlbumStatus.public],
			limit: Math.min(limit ?? defaultLimit, maxLimit),
			sort: "datePublished",
			order: "DESC",
		});
		const coverPhotos = await this.photos.getCoverPhotosByAlbums(albums.map((album) => album.id));

		return albums.map((album) => this.serializeAlbum(album, coverPhotos.get(album.id)));
	}

	async getAlbum(albumId: number) {
		const album = await this.getPublicAlbum(albumId);
		const [coverPhotos, event, groups, videos] = await Promise.all([
			this.photos.getCoverPhotosByAlbums([album.id]),
			album.eventId ? this.events.getPublicEvent(album.eventId) : null,
			this.groups.getGroups(),
			this.albumVideos.getVideos(album.id, { members: false }),
		]);

		return {
			...this.serializeAlbum(album, coverPhotos.get(album.id)),
			description: album.description ?? null,
			chronicle: album.chronicleFileName
				? {
						fileName: album.chronicleFileName,
						size: album.chronicleSize,
						updatedAt: album.chronicleUpdatedAt,
						url: `${this.baseUrl}/albums/${album.id}/chronicle`,
					}
				: null,
			event: event
				? {
						id: event.id,
						name: event.name,
						type: event.type,
						dateFrom: event.dateFrom,
						dateTill: event.dateTill,
						groups: this.groupNames(event, new Map(groups.map((group) => [group.id, group.shortName]))),
						leadersEvent: event.leadersEvent,
						leaders: (event.leaders ?? []).map((member) => ({ id: member.id, nickname: member.nickname })),
						river: event.river,
						waterKm: event.waterKm,
					}
				: null,
			videos: videos.map((video) => ({
				id: video.id,
				youtubeId: video.youtubeId,
				caption: video.caption,
				url: getYoutubeVideoUrl(video.youtubeId),
				embedUrl: getYoutubeEmbedUrl(video.youtubeId),
			})),
			downloadUrl: `${this.baseUrl}/albums/${album.id}/download`,
		};
	}

	async getAlbumChronicleFile(albumId: number): Promise<{ path: string; filename: string }> {
		const album = await this.getPublicAlbum(albumId);
		if (!album.chronicleFileName) throw new NotFoundException();

		return { path: getAlbumChroniclePath(this.config.fs.albumsDir, album), filename: album.chronicleFileName };
	}

	async getAlbumPhotos(albumId: number) {
		const album = await this.getPublicAlbum(albumId);
		const photos = await this.photos.getPhotos({ album: album.id });

		return photos.map((photo) => ({
			...this.serializePhoto(photo),
			caption: photo.caption ?? null,
			takenAt: photo.timestamp,
		}));
	}

	async getAlbumDownload(albumId: number): Promise<{ album: Album; photos: Photo[] }> {
		const album = await this.getPublicAlbum(albumId);
		const photos = await this.photos.getPhotos({ album: album.id });
		if (!photos.length) throw new NotFoundException("Album has no downloadable photos.");

		return { album, photos };
	}

	async getPhotoImagePath(photoId: number, size: PhotoSizes): Promise<{ path: string; name: string }> {
		if (!Object.values(PhotoSizes).includes(size)) throw new NotFoundException("Unknown image size.");

		const photo = await this.photos.getPhoto(photoId);
		if (!photo) throw new NotFoundException();
		await this.getPublicAlbum(photo.albumId);

		return { path: this.photosFiles.getPhotoImagePath(photo, size), name: photo.name };
	}

	async getGroups() {
		const groups = await this.groups.getPublicGroups();

		return groups.map((group) => ({
			id: group.id,
			shortName: group.shortName,
			name: group.name,
			color: group.color,
			darkColor: group.darkColor,
			children: group.children,
			meetingDay: group.meetingDay,
			leader: group.leader
				? {
						id: group.leader.id,
						nickname: group.leader.nickname,
						firstName: group.leader.firstName ?? null,
						lastName: group.leader.lastName ?? null,
						email: group.leader.email ?? null,
						mobile: group.leader.mobile ?? null,
						profilePhotoUrl: group.leader.profilePhotoUpdatedAt
							? `${this.baseUrl}/groups/${group.id}/leader/profile-photo?v=${group.leader.profilePhotoUpdatedAt.getTime()}`
							: null,
					}
				: null,
		}));
	}

	async getCamps(): Promise<unknown[]> {
		const rows: { camp: unknown }[] = await this.dataSource.query(
			`SELECT json_build_object(
				'id', e.id,
				'kind', e.kind,
				'name', e.name,
				'dateFrom', to_char(e.date_from, 'YYYY-MM-DD'),
				'dateTill', to_char(e.date_till, 'YYYY-MM-DD'),
				'place', e.place,
				'river', e.river,
				'price', e.price,
				'theme', e.camp_theme,
				'groups', COALESCE((
					SELECT json_agg(g.short_name ORDER BY g.short_name COLLATE natural_numeric)
					FROM events_groups eg JOIN groups g ON g.id = eg.group_id AND g.deleted_at IS NULL
					WHERE eg.event_id = e.id
				), '[]'::json),
				'leadersEvent', e.leaders_event,
				'leader', (
					SELECT json_build_object(
						'id', m.id,
						'nickname', m.nickname,
						'firstName', m.first_name,
						'lastName', m.last_name,
						'email', m.email,
						'mobile', m.mobile
					)
					FROM events_attendees ea JOIN members m ON m.id = ea.member_id AND m.deleted_at IS NULL
					WHERE ea.event_id = e.id AND ea.type = 'leader'
					ORDER BY ea.position ASC NULLS LAST, m.nickname
					LIMIT 1
				),
				'registrationUrl', CASE WHEN e.has_registration THEN $3::text || '/program/' || e.id || '/registration' END
			) AS camp
			FROM events e
			WHERE e.deleted_at IS NULL AND e.status = $1 AND e.kind <> $2 AND e.date_till >= CURRENT_DATE
			ORDER BY e.date_from, e.id`,
			[EventStates.public, EventKinds.akce, this.baseUrl],
		);

		return rows.map((row) => row.camp);
	}

	async getCampsHistory(): Promise<unknown[]> {
		const rows: { year: unknown }[] = await this.dataSource.query(
			`SELECT json_build_object(
				'year', y.year,
				'camps', json_agg(json_build_object(
					'id', y.id,
					'kind', y.kind,
					'name', y.name,
					'dateFrom', to_char(y.date_from, 'YYYY-MM-DD'),
					'dateTill', to_char(y.date_till, 'YYYY-MM-DD'),
					'place', y.place,
					'river', y.river,
					'theme', y.camp_theme,
					'leader', (
						SELECT m.nickname
						FROM events_attendees ea JOIN members m ON m.id = ea.member_id AND m.deleted_at IS NULL
						WHERE ea.event_id = y.id AND ea.type = 'leader'
						ORDER BY ea.position ASC NULLS LAST, m.nickname
						LIMIT 1
					),
					'albumId', y.album_id
				) ORDER BY y.date_from, y.id)
			) AS year
			FROM (
				SELECT e.*, EXTRACT(YEAR FROM e.date_from)::int AS year, a.id AS album_id
				FROM events e
				LEFT JOIN albums a ON a.event_id = e.id AND a.status = $3 AND a.deleted_at IS NULL
				WHERE e.deleted_at IS NULL AND e.status <> $1 AND e.kind <> $2 AND e.date_till < CURRENT_DATE
			) y
			GROUP BY y.year
			ORDER BY y.year DESC`,
			[EventStates.cancelled, EventKinds.akce, AlbumStatus.public],
		);

		return rows.map((row) => row.year);
	}

	async getGroupLeaderProfilePhotoPath(groupId: number): Promise<string> {
		const groups = await this.groups.getPublicGroups();
		const leader = groups.find((group) => group.id === groupId)?.leader;
		if (!leader?.profilePhotoUpdatedAt) throw new NotFoundException();

		return join(this.config.fs.membersDir, String(leader.id), "profile_photo.jpg");
	}

	async getBoardMembers() {
		const boardMembers = await this.boardMembers.getBoardMembers({ contacts: true });

		return boardMembers.map(({ function: role, member }) => ({
			memberId: member!.id,
			function: role,
			nickname: member!.nickname,
			firstName: member!.firstName ?? null,
			lastName: member!.lastName ?? null,
			email: member!.email ?? null,
			mobile: member!.mobile ?? null,
			profilePhotoUrl: member!.profilePhotoUpdatedAt
				? `${this.baseUrl}/board-members/${member!.id}/profile-photo?v=${member!.profilePhotoUpdatedAt.getTime()}`
				: null,
		}));
	}

	async getBoardMemberProfilePhotoPath(memberId: number): Promise<string> {
		const boardMembers = await this.boardMembers.getBoardMembers();
		const member = boardMembers.find((boardMember) => boardMember.memberId === memberId)?.member;
		if (!member?.profilePhotoUpdatedAt) throw new NotFoundException();

		return join(this.config.fs.membersDir, String(member.id), "profile_photo.jpg");
	}

	private async getPublicAlbum(albumId: number) {
		const album = await this.albums.getAlbum(albumId);
		if (!album || album.status !== AlbumStatus.public) throw new NotFoundException();
		return album;
	}

	private groupNames(event: Event, groupNames: Map<number, string>) {
		const ids = new Set(event.groupsIds ?? []);
		return [...groupNames].filter(([id]) => ids.has(id)).map(([, name]) => name);
	}

	private serializeAlbum(album: Album, coverPhoto: Photo | undefined) {
		return {
			id: album.id,
			name: album.name,
			dateFrom: album.dateFrom,
			dateTill: album.dateTill,
			publishedAt: album.datePublished,
			coverPhoto: coverPhoto ? this.serializePhoto(coverPhoto) : null,
		};
	}

	private serializePhoto(photo: Photo) {
		const url = `${this.baseUrl}/photos/${photo.id}`;
		const version = photo.rotation ? `?r=${photo.rotation}` : "";

		return {
			id: photo.id,
			width: photo.width,
			height: photo.height,
			bg: photo.bg ?? null,
			urls: {
				small: `${url}/${PhotoSizes.small}${version}`,
				big: `${url}/${PhotoSizes.big}${version}`,
				original: `${url}/${PhotoSizes.original}${version}`,
			},
		};
	}
}
