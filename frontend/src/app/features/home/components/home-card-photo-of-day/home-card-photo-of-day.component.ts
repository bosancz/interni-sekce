import { Component, computed, effect, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { IonIcon, IonSkeletonText } from "@ionic/angular/standalone";
import { addIcons } from "ionicons";
import { imagesOutline } from "ionicons/icons";
import { ApiService } from "src/app/core/services/api.service";
import { ModalService } from "src/app/core/services/modal.service";
import { PhotoViewerComponent } from "src/app/features/albums/components/photo-viewer/photo-viewer.component";
import { CardContentComponent } from "src/app/shared/components/card-content/card-content.component";
import { CardHeaderComponent } from "src/app/shared/components/card-header/card-header.component";
import { CardTitleComponent } from "src/app/shared/components/card-title/card-title.component";
import { CardComponent } from "src/app/shared/components/card/card.component";
import { DateRangePipe } from "src/app/shared/pipes/date-range.pipe";
import { PhotoImageUrlPipe } from "src/app/shared/pipes/photo-image-url.pipe";
import { SDK } from "src/sdk";
import { MemberNamePipe } from "src/app/shared/pipes/member-name.pipe";

@Component({
	selector: "bo-home-card-photo-of-day",
	templateUrl: "./home-card-photo-of-day.component.html",
	styleUrls: ["./home-card-photo-of-day.component.scss"],

	imports: [
		MemberNamePipe,
		DateRangePipe,
		RouterLink,
		IonIcon,
		IonSkeletonText,
		CardComponent,
		CardHeaderComponent,
		CardTitleComponent,
		CardContentComponent,
		PhotoImageUrlPipe,
	],
})
export class HomeCardPhotoOfDayComponent {
	daily = signal<SDK.PhotoDailyResponse | undefined>(undefined);

	canSeePhoto = computed(() => this.api.links()?.getDailyPhoto?.allowed ?? false);

	constructor(
		private api: ApiService,
		private modalService: ModalService,
	) {
		addIcons({ imagesOutline });

		effect(() => {
			if (this.canSeePhoto() && this.daily() === undefined) this.loadPhoto();
		});
	}

	async loadPhoto() {
		const daily = await this.api.PhotoGalleryApi.getDailyPhoto().then((res) => res.data);
		this.daily.set(daily);
	}

	async openPhoto(photo: SDK.PhotoResponseWithLinks) {
		await this.modalService.modal(
			PhotoViewerComponent,
			{ photos: [photo], startPhoto: photo },
			{ cssClass: "ion-modal-lg" },
		);
	}
}
