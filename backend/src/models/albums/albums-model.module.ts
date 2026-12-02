import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { FilesModule } from "src/models/files/files.module";
import { NotificationsModelModule } from "src/models/notifications/notifications-model.module";
import { Member } from "src/models/members/entities/member.entity";
import { SettingsModelModule } from "src/models/settings/settings-model.module";
import { WORKER_TASK_QUEUE, WorkerTasks } from "src/models/worker/worker-queues";
import { CleanAlbumsMetadataCommand } from "./commands/clean-album-metadata.command";
import { FacesMatchCommand } from "./commands/faces-match.command";
import { FacesNotifyCommand } from "./commands/faces-notify.command";
import { FixPhotoDimensionsCommand } from "./commands/fix-photo-dimensions.command";
import { MembersProfilePhotosCommand } from "./commands/members-profile-photos.command";
import { PhotosExifCommand } from "./commands/photos-exif.command";
import { WriteAlbumsMetadataCommand } from "./commands/write-album-metadata.command";
import { AlbumVideo } from "./entities/album-video.entity";
import { Album } from "./entities/album.entity";
import { PhotoCategory } from "./entities/photo-category.entity";
import { PhotoEmbedding } from "./entities/photo-embedding.entity";
import { PhotoFace } from "./entities/photo-face.entity";
import { Photo } from "./entities/photo.entity";
import { AlbumVideosRepository } from "./repositories/album-videos.repository";
import { AlbumsRepository } from "./repositories/albums.repository";
import { PhotosRepository } from "./repositories/photos.repository";
import { AlbumsMetadataService } from "./services/albums-metadata.service";
import { MemberProfilePhotoService } from "./services/member-profile-photo.service";
import { PhotoCategoriesService } from "./services/photo-categories.service";
import { PhotoEmbeddingsService } from "./services/photo-embeddings.service";
import { FaceMatchingWorkerService } from "./services/face-matching-worker.service";
import { PhotoFacesMatchingService } from "./services/photo-faces-matching.service";
import { PhotoFacesNotificationsService } from "./services/photo-faces-notifications.service";
import { PhotoFacesService } from "./services/photo-faces.service";
import { PhotosFilesService } from "./services/photos-files.service";
import { PhotosMaintenanceService } from "./services/photos-maintenance.service";

@Module({
	imports: [
		TypeOrmModule.forFeature([Album, AlbumVideo, Photo, PhotoFace, PhotoEmbedding, PhotoCategory, Member]),
		FilesModule,
		NotificationsModelModule,
		SettingsModelModule,
		BullModule.registerQueue({ name: WORKER_TASK_QUEUE(WorkerTasks.matchFaces) }),
	],
	providers: [
		AlbumsRepository,
		AlbumVideosRepository,
		AlbumsMetadataService,
		PhotoCategoriesService,
		PhotoEmbeddingsService,
		PhotoFacesService,
		FaceMatchingWorkerService,
		PhotoFacesMatchingService,
		PhotoFacesNotificationsService,
		PhotosRepository,
		PhotosFilesService,
		PhotosMaintenanceService,
		WriteAlbumsMetadataCommand,
		CleanAlbumsMetadataCommand,
		FixPhotoDimensionsCommand,
		PhotosExifCommand,
		FacesMatchCommand,
		FacesNotifyCommand,
		MemberProfilePhotoService,
		MembersProfilePhotosCommand,
	],
	exports: [
		AlbumsRepository,
		AlbumVideosRepository,
		PhotosRepository,
		PhotosFilesService,
		PhotoCategoriesService,
		PhotoEmbeddingsService,
		PhotoFacesService,
		PhotoFacesMatchingService,
		PhotoFacesNotificationsService,
		MemberProfilePhotoService,
	],
})
export class AlbumsModelModule {}
