import { Component, computed, effect, input, signal } from "@angular/core";
import { DomSanitizer, SafeResourceUrl } from "@angular/platform-browser";
import { RouterLink } from "@angular/router";
import { IonButton, IonIcon } from "@ionic/angular/standalone";
import { addIcons } from "ionicons";
import { addOutline, createOutline, logoYoutube, trashOutline } from "ionicons/icons";
import { ApiService } from "src/app/core/services/api.service";
import { ModalService } from "src/app/core/services/modal.service";
import { ToastService } from "src/app/core/services/toast.service";
import { AvatarComponent } from "src/app/shared/components/avatar/avatar.component";
import { TooltipDirective } from "src/app/shared/directives/tooltip.directive";
import { GroupPipe } from "src/app/shared/pipes/group.pipe";
import { MemberProfilePhotoUrlPipe } from "src/app/shared/pipes/member-profile-photo-url.pipe";
import { TypographyPipe } from "src/app/shared/pipes/typography.pipe";
import { SDK } from "src/sdk";
import { AlbumVideoModalComponent } from "../album-video-modal/album-video-modal.component";
import { MemberNamePipe } from "src/app/shared/pipes/member-name.pipe";

interface AlbumVideoView {
	video: SDK.AlbumVideoResponseWithLinks;
	embedUrl: SafeResourceUrl;
}

@Component({
	selector: "bo-album-videos",
	templateUrl: "./album-videos.component.html",
	styleUrl: "./album-videos.component.scss",
	host: { "[class.compact]": "!videos()?.length" },
	imports: [
		MemberNamePipe,
		IonButton,
		IonIcon,
		RouterLink,
		AvatarComponent,
		TooltipDirective,
		GroupPipe,
		MemberProfilePhotoUrlPipe,
		TypographyPipe,
	],
})
export class AlbumVideosComponent {
	album = input<SDK.AlbumResponseWithLinks | undefined>(undefined);

	readonly noPermissionText = "K tomuto albu nemáš oprávnění.";

	videos = signal<SDK.AlbumVideoResponseWithLinks[] | undefined>(undefined);

	items = computed<AlbumVideoView[]>(() =>
		(this.videos() ?? []).map((video) => ({
			video,
			embedUrl: this.sanitizer.bypassSecurityTrustResourceUrl(video.embedUrl),
		})),
	);

	canAdd = computed(() => this.album()?._links?.createAlbumVideo?.allowed ?? false);

	private loadedAlbumId?: number;

	constructor(
		private readonly api: ApiService,
		private readonly modalService: ModalService,
		private readonly toastService: ToastService,
		private readonly sanitizer: DomSanitizer,
	) {
		addIcons({ addOutline, createOutline, logoYoutube, trashOutline });

		effect(() => {
			const album = this.album();
			if (!album || album.id === this.loadedAlbumId) return;
			this.loadedAlbumId = album.id;
			this.load(album);
		});
	}

	async load(album: SDK.AlbumResponseWithLinks) {
		if (!album._links.listAlbumVideos?.allowed) return this.videos.set([]);
		const videos = await this.api.PhotoGalleryApi.listAlbumVideos(album.id).then((res) => res.data);
		if (this.album()?.id === album.id) this.videos.set(videos);
	}

	async add() {
		const album = this.album();
		if (!album || !this.canAdd()) return;

		const video = await this.modalService.componentModal(
			AlbumVideoModalComponent,
			{ album },
			{ cssClass: "dialog-brand" },
		);
		if (!video) return;

		this.videos.update((videos) => [...(videos ?? []), video]);
		this.toastService.toast("Video přidáno.");
	}

	async edit(video: SDK.AlbumVideoResponseWithLinks) {
		const album = this.album();
		if (!album || !video._links.updateAlbumVideo.allowed) return;

		const updated = await this.modalService.componentModal(
			AlbumVideoModalComponent,
			{ album, video },
			{ cssClass: "dialog-brand" },
		);
		if (!updated) return;

		this.videos.update((videos) => videos?.map((item) => (item.id === updated.id ? updated : item)));
		this.toastService.toast("Uloženo.");
	}

	async delete(video: SDK.AlbumVideoResponseWithLinks) {
		const album = this.album();
		if (!album || !video._links.deleteAlbumVideo.allowed) return;

		const confirmed = await this.modalService.deleteConfirmationModal(
			"Opravdu chceš video z alba odebrat? Na YouTube zůstane.",
			{ header: "Odebrat video?", buttonText: "Odebrat" },
		);
		if (!confirmed) return;

		try {
			await this.api.PhotoGalleryApi.deleteAlbumVideo(album.id, video.id);
		} catch (e) {
			this.toastService.toast("Nepodařilo se odebrat video.", { color: "warning" });
			return;
		}

		this.videos.update((videos) => videos?.filter((item) => item.id !== video.id));
		this.toastService.toast("Video odebráno.");
	}
}
