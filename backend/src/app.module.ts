import { Module } from "@nestjs/common";
import { MulterModule } from "@nestjs/platform-express";
import { ServeStaticModule } from "@nestjs/serve-static";
import { memoryStorage } from "multer";
import { AccessControlModule } from "./access-control/access-control.module";
import { AccountModule } from "./api/account/account.module";
import { AlbumsModule } from "./api/albums/albums.module";
import { AuditLogModule } from "./api/audit-log/audit-log.module";
import { BackupsModule } from "./api/backups/backups.module";
import { EventsModule } from "./api/events/events.module";
import { FeedbackModule } from "./api/feedback/feedback.module";
import { MembersModule } from "./api/members/members.module";
import { NotificationsModule } from "./api/notifications/notifications.module";
import { OauthModule } from "./api/oauth/oauth.module";
import { PaymentsModule } from "./api/payments/payments.module";
import { PublicModule } from "./api/public/public.module";
import { PublicV2Module } from "./api/public-v2/public-v2.module";
import { RootModule } from "./api/root/root.module";
import { StatisticsModule } from "./api/statistics/statistics.module";
import { UsersModule } from "./api/users/users.module";
import { WorkerModule } from "./api/worker/worker.module";
import { AuthModule } from "./auth/auth.module";
import { Config, ConfigModule } from "./config";
import { DatabaseModule } from "./database/database.module";
import { AlbumsModelModule } from "./models/albums/albums-model.module";
import { BackupsModelModule } from "./models/backups/backups-model.module";
import { BugReportsModelModule } from "./models/bug-reports/bug-reports-model.module";
import { FilesModule } from "./models/files/files.module";
import { GoogleModelModule } from "./models/google/google-model.module";
import { MailService } from "./models/mail/services/mail.service";
import { MembersModelModule } from "./models/members/members-model.module";
import { NotificationsModelModule } from "./models/notifications/notifications-model.module";
import { SettingsModelModule } from "./models/settings/settings-model.module";
import { StatisticsModelModule } from "./models/statistics/statistics-model.module";
import { UsersModelModule } from "./models/users/users-model.module";
import { NotificationsProcessorModule } from "./models/notifications/notifications-processor.module";
import { QueueModelModule } from "./models/queues/queue-model.module";
import { WorkerModelModule } from "./models/worker/worker-model.module";
import { SeedModule } from "./seed/seed.module";

@Module({
	imports: [
		DatabaseModule,
		ConfigModule,
		ServeStaticModule.forRootAsync({
			inject: [Config],
			useFactory: (config: Config) => [{ rootPath: config.server.staticRoot }],
		}),
		MulterModule.register({
			storage: memoryStorage(),
			limits: {
				fileSize: 1024 * 1024 * 100,
			},
		}),
		EventsModule,
		EventsModule,
		FeedbackModule,
		PublicModule,
		PublicV2Module,
		MembersModule,
		PaymentsModule,
		AuthModule,
		UsersModule,
		MembersModelModule,
		SettingsModelModule,
		AlbumsModelModule,
		UsersModelModule,
		NotificationsModelModule,
		BugReportsModelModule,
		BackupsModelModule,
		BackupsModule,
		AuditLogModule,
		NotificationsModule,
		AlbumsModule,
		AccessControlModule,
		AccountModule,
		OauthModule,
		StatisticsModule,
		RootModule,
		StatisticsModelModule,
		GoogleModelModule,
		FilesModule,
		SeedModule,
		QueueModelModule,
		WorkerModelModule.forRoot({ processors: true }),
		NotificationsProcessorModule,
		WorkerModule,
	],
	controllers: [],
	providers: [MailService],
})
export class AppModule {}
