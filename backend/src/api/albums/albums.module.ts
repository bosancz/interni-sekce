import { FilesModule } from "src/models/files/files.module";
import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AlbumsModelModule } from "src/models/albums/albums-model.module";
import { Album } from "src/models/albums/entities/album.entity";
import { MembersModelModule } from "src/models/members/members-model.module";
import { NotificationsModelModule } from "src/models/notifications/notifications-model.module";
import { AlbumVideosController } from "./controllers/album-videos.controller";
import { AlbumsController } from "./controllers/albums.controller";
import { PhotoFacesController } from "./controllers/photo-faces.controller";
import { PhotosController } from "./controllers/photos.controller";

@Module({
	imports: [
		AlbumsModelModule,
		FilesModule,
		MembersModelModule,
		NotificationsModelModule,
		TypeOrmModule.forFeature([Album]),
	],
	controllers: [AlbumsController, AlbumVideosController, PhotosController, PhotoFacesController],
})
export class AlbumsModule {}
