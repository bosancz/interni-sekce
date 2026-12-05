import {
	AfterViewInit,
	Component,
	computed,
	ElementRef,
	NgZone,
	OnDestroy,
	OnInit,
	signal,
	viewChild,
} from "@angular/core";
import { DatePipe } from "@angular/common";
import { ActivatedRoute, Router } from "@angular/router";
import { ActionSheetController, IonButton, IonIcon, ViewWillLeave } from "@ionic/angular/standalone";
import { UntilDestroy, untilDestroyed } from "@ngneat/until-destroy";
import { addIcons } from "ionicons";
import {
	calendarOutline,
	downloadOutline,
	eyeOffOutline,
	eyeOutline,
	openOutline,
	starOutline,
	textOutline,
	trash,
	warningOutline,
} from "ionicons/icons";
import { ApiService } from "src/app/core/services/api.service";
import { ModalService } from "src/app/core/services/modal.service";
import { PhotoUploadService } from "src/app/core/services/photo-upload.service";
import { PlatformService } from "src/app/core/services/platform.service";
import { ToastService } from "src/app/core/services/toast.service";
import { Action } from "src/app/shared/components/action-buttons/action-buttons.component";
import { PageContentComponent } from "src/app/shared/components/page-content/page-content.component";
import { PageHeaderComponent } from "src/app/shared/components/page-header/page-header.component";
import { TooltipDirective } from "src/app/shared/directives/tooltip.directive";
import { AlbumPipe } from "src/app/shared/pipes/album.pipe";
import { PhotoImageUrlPipe } from "src/app/shared/pipes/photo-image-url.pipe";
import { Config } from "src/config";
import { SDK } from "src/sdk";
import { AlbumDescriptionComponent } from "../../components/album-description/album-description.component";
import { AlbumGalleryComponent } from "../../components/album-gallery/album-gallery.component";
import { AlbumVideosComponent } from "../../components/album-videos/album-videos.component";
import { AlbumInfoComponent } from "../../components/album-info/album-info.component";
import { AlbumFaceReviewModalComponent } from "../../components/album-face-review-modal/album-face-review-modal.component";
import { AlbumTitlePhotoModalComponent } from "../../components/album-title-photo-modal/album-title-photo-modal.component";
import { PhotoViewerComponent } from "../../components/photo-viewer/photo-viewer.component";
import { PhotosUploadComponent } from "../../components/photos-upload/photos-upload.component";

const TITLE_PHOTO_ASPECT_RATIO = 7 / 5;

@UntilDestroy()
@Component({
	selector: "bo-albums-view-info",
	templateUrl: "./albums-view-info.component.html",
	styleUrl: "./albums-view-info.component.scss",

	imports: [
		PageHeaderComponent,
		PageContentComponent,
		AlbumInfoComponent,
		AlbumGalleryComponent,
		PhotoImageUrlPipe,
		AlbumPipe,
		DatePipe,
		TooltipDirective,
		IonButton,
		IonIcon,
		AlbumDescriptionComponent,
		AlbumVideosComponent,
	],
})
export class AlbumsViewInfoComponent implements OnInit, AfterViewInit, OnDestroy, ViewWillLeave {
	album = signal<SDK.AlbumResponseWithLinks | undefined>(undefined);

	photos = signal<SDK.PhotoResponseWithLinks[] | undefined>(undefined);

	photosView = signal<"gallery" | "manage">("gallery");

	selecting = signal(false);

	selectedPhotos = signal<SDK.PhotoResponseWithLinks[]>([]);

	editingCaptions = signal(false);

	captionDrafts = signal<Record<number, string>>({});

	savingCaptions = signal(false);

	changedCaptions = computed(() => {
		const drafts = this.captionDrafts();
		return (this.photos() ?? []).filter(
			(photo) => photo.id in drafts && drafts[photo.id].trim() !== (photo.caption ?? ""),
		);
	});

	titlePhoto = computed(() => this.photos()?.find((photo) => photo.titlePhoto));

	titlePhotoMissing = computed(() => !!this.photos()?.length && !this.titlePhoto());

	previewPhoto = computed(() => this.titlePhoto() ?? this.photos()?.[0]);

	titlePhotoWidth = computed(() => {
		const height = this.albumInfoHeight();
		if (!height) return null;
		return height * TITLE_PHOTO_ASPECT_RATIO;
	});

	private albumInfo = viewChild.required("albumInfo", { read: ElementRef<HTMLElement> });

	private albumInfoHeight = signal(0);

	private resizeObserver?: ResizeObserver;

	headerActions = computed<Action[]>(() => {
		const album = this.album();
		if (!album) return [];
		return this.getAlbumActions(album);
	});

	photosModal?: HTMLIonModalElement;
	sortSheet?: HTMLIonActionSheetElement;

	constructor(
		private route: ActivatedRoute,
		private router: Router,
		private api: ApiService,
		private toastService: ToastService,
		private actionSheetController: ActionSheetController,
		private modalService: ModalService,
		private platformService: PlatformService,
		private ngZone: NgZone,
		private photoUploadService: PhotoUploadService,
		private config: Config,
	) {
		addIcons({
			openOutline,
			downloadOutline,
			eyeOutline,
			eyeOffOutline,
			trash,
			calendarOutline,
			textOutline,
			starOutline,
			warningOutline,
		});
	}

	ngOnInit(): void {
		this.route.params.pipe(untilDestroyed(this)).subscribe(async (params) => {
			if (this.album()?.id === Number(params["album"])) return;
			await this.loadAlbum(params["album"]);
			this.openPhotoFromUrl();
		});

		this.photoUploadService.albumFinished.pipe(untilDestroyed(this)).subscribe((albumId) => {
			if (this.album()?.id === albumId) this.loadAlbum(albumId);
		});
	}

	ngAfterViewInit() {
		this.resizeObserver = new ResizeObserver(() => {
			const height = this.albumInfo().nativeElement.offsetHeight;
			this.ngZone.run(() => this.albumInfoHeight.set(height));
		});

		this.resizeObserver.observe(this.albumInfo().nativeElement);
	}

	ngOnDestroy() {
		this.resizeObserver?.disconnect();
	}

	ionViewWillLeave() {
		this.sortSheet?.dismiss();
		this.photosModal?.dismiss();
	}

	async updateAlbum(data: SDK.AlbumUpdateBody) {
		const album = this.album();
		if (!album) return;

		try {
			await this.api.PhotoGalleryApi.updateAlbum(album.id, data);
			this.toastService.toast("Uloženo.");
		} catch (e) {
			this.toastService.toast("Nepodařilo se uložit změny.", { color: "warning" });
		}

		await this.loadAlbum(album.id);
	}

	async selectTitlePhoto() {
		const album = this.album();
		const photos = this.photos();
		if (!album || !photos?.length) return;

		const photo = await this.modalService.componentModal(
			AlbumTitlePhotoModalComponent,
			{ photos, selectedId: this.titlePhoto()?.id },
			{ cssClass: "dialog-picker" },
		);
		if (!photo) return;

		try {
			await this.api.PhotoGalleryApi.setAlbumTitlePhoto(album.id, { photoId: photo.id });
			this.toastService.toast("Nastaveno jako titulní fotka.");
		} catch (e) {
			this.toastService.toast("Nepodařilo se uložit titulní fotku.", { color: "warning" });
			return;
		}

		this.photos.update((items) => items?.map((item) => ({ ...item, titlePhoto: item.id === photo.id })));
	}

	async loadAlbum(albumId: number) {
		const album = await this.api.PhotoGalleryApi.getAlbum(albumId).then((res) => res.data);
		this.album.set(album);

		const photos = await this.api.PhotoGalleryApi.getAlbumPhotos(albumId).then((res) => res.data);
		this.photos.set(photos);
	}

	private openPhotoFromUrl() {
		if (this.photosModal) return;

		const photoId = this.route.snapshot.queryParams["photo"];
		if (!photoId) return;

		const photo = this.photos()?.find((item) => String(item.id) === String(photoId));
		if (photo) this.openPhoto(photo);
	}

	onGalleryClick(photo: SDK.PhotoResponseWithLinks) {
		this.openPhoto(photo);
	}

	onListClick(event: CustomEvent<SDK.PhotoResponseWithLinks | undefined>) {
		if (this.selecting() || this.editingCaptions()) return;
		if (!event.detail) return;
		this.openPhoto(event.detail);
	}

	async openPhoto(photo: SDK.PhotoResponseWithLinks) {
		if (this.photosModal) return;

		const photos = this.photos();
		const originalCount = photos?.length;

		await this.router.navigate([], {
			queryParams: { photo: null },
			queryParamsHandling: "merge",
			replaceUrl: true,
		});

		this.photosModal = await this.modalService.modal(
			PhotoViewerComponent,
			{ photos, startPhoto: photo },
			{ cssClass: "ion-modal-lg" },
		);

		this.photosModal.onWillDismiss().then(() => {
			this.photosModal = undefined;

			const album = this.album();
			const photos = this.photos();
			if (photos?.length !== originalCount && album) {
				this.loadAlbum(album.id);
			} else if (photos) {
				this.photos.set([...photos]);
			}
		});
	}

	async onReorder(photos: SDK.PhotoResponseWithLinks[]) {
		this.photos.set(photos);
		await this.persistOrder(photos);
	}

	async sortPhotos() {
		const options = [
			{
				value: "date",
				text: "Podle data",
				icon: "calendar-outline",
				compare: (a: SDK.PhotoResponseWithLinks, b: SDK.PhotoResponseWithLinks) =>
					a.timestamp.localeCompare(b.timestamp),
			},
			{
				value: "name",
				text: "Podle jména",
				icon: "text-outline",
				compare: (a: SDK.PhotoResponseWithLinks, b: SDK.PhotoResponseWithLinks) => a.name.localeCompare(b.name),
			},
		];

		if (this.platformService.isLg.value) {
			const value = await this.modalService.selectModal({
				header: "Seřadit fotky",
				message: "Vlastní pořadí fotek se ztratí.",
				values: options.map((option) => ({ label: option.text, value: option.value })),
				value: options[0].value,
				buttonText: "Seřadit",
			});
			const option = options.find((item) => item.value === value);
			if (option) this.applySort(option.compare);
			return;
		}

		this.sortSheet = await this.actionSheetController.create({
			header: "Seřadit fotky",
			subHeader: "Vlastní pořadí fotek se ztratí.",
			buttons: [
				...options.map((option) => ({
					text: option.text,
					icon: option.icon,
					handler: () => this.applySort(option.compare),
				})),
				{ text: "Zrušit", role: "cancel" },
			],
		});

		this.sortSheet.present();
	}

	private async applySort(compare: (a: SDK.PhotoResponseWithLinks, b: SDK.PhotoResponseWithLinks) => number) {
		const photos = [...(this.photos() ?? [])].sort(compare);
		this.photos.set(photos);
		await this.persistOrder(photos);
	}

	private async persistOrder(photos: SDK.PhotoResponseWithLinks[]) {
		const album = this.album();
		if (!album) return;

		try {
			await this.api.PhotoGalleryApi.reorderAlbumPhotos(album.id, { photoIds: photos.map((photo) => photo.id) });
		} catch (e) {
			this.toastService.toast("Nepodařilo se uložit pořadí fotek.", { color: "warning" });
			await this.loadAlbum(album.id);
		}
	}

	startEditingCaptions() {
		this.cancelSelecting();
		this.captionDrafts.set({});
		this.editingCaptions.set(true);
	}

	cancelEditingCaptions() {
		this.editingCaptions.set(false);
		this.captionDrafts.set({});
	}

	setCaptionDraft(photo: SDK.PhotoResponseWithLinks, caption: string) {
		this.captionDrafts.update((drafts) => ({ ...drafts, [photo.id]: caption }));
	}

	async saveCaptions() {
		const changed = this.changedCaptions();
		if (!changed.length) return;

		const drafts = this.captionDrafts();
		const failed: SDK.PhotoResponseWithLinks[] = [];

		this.savingCaptions.set(true);

		for (const photo of changed) {
			const caption = drafts[photo.id].trim() || null;
			try {
				await this.api.PhotoGalleryApi.updatePhoto(photo.id, { caption });
				photo.caption = caption;
			} catch (e) {
				failed.push(photo);
			}
		}

		this.savingCaptions.set(false);
		this.photos.update((photos) => (photos ? [...photos] : photos));

		if (failed.length) {
			this.captionDrafts.set(Object.fromEntries(failed.map((photo) => [photo.id, drafts[photo.id]])));
			this.toastService.toast(`Nepodařilo se uložit popisky (${failed.length}).`, { color: "warning" });
			return;
		}

		this.toastService.toast("Popisky uloženy.");
		this.cancelEditingCaptions();
	}

	startSelecting() {
		this.selecting.set(true);
		this.selectedPhotos.set([]);
	}

	cancelSelecting() {
		this.selecting.set(false);
		this.selectedPhotos.set([]);
	}

	onLongPress(photo: SDK.PhotoResponseWithLinks) {
		if (this.selecting() || this.editingCaptions()) return;
		this.selecting.set(true);
		this.selectedPhotos.set([photo]);
	}

	async deleteSelected() {
		const selected = this.selectedPhotos();
		if (!selected.length) return;

		const confirmed = await this.modalService.deleteConfirmationModal(
			`Opravdu chcete smazat vybrané fotky (${selected.length})? Půjde je obnovit ze smazaných fotek.`,
			{ header: "Smazat fotky?" },
		);
		if (confirmed) await this.deleteSelectedConfirmed();
	}

	private async deleteSelectedConfirmed() {
		const toast = await this.toastService.toast("Mažu fotky...");

		const selected = this.selectedPhotos();
		for (let photo of selected) {
			await this.api.PhotoGalleryApi.deletePhoto(photo.id);
		}

		const album = this.album();
		if (album) {
			await this.loadAlbum(album.id);
		}

		toast.dismiss();
		this.toastService.toast("Fotky smazány");
		this.cancelSelecting();
	}

	async reviewFaces() {
		const album = this.album();
		if (!album) return;

		await this.modalService.componentModal(
			AlbumFaceReviewModalComponent,
			{ album },
			{ cssClass: "dialog-face-review" },
		);
	}

	async uploadPhotos(files: File[]) {
		const album = this.album();
		if (!album) return;

		this.photoUploadService.add(album, files);

		await this.modalService.componentModal(
			PhotosUploadComponent,
			{ album },
			{ backdropDismiss: false, cssClass: "dialog-upload" },
		);
	}

	private async publish() {
		const album = this.album();
		if (!album?._links.publishAlbum.allowed) return;
		await this.api.PhotoGalleryApi.publishAlbum(album.id);
		await this.loadAlbum(album.id);
		this.toastService.toast("Publikováno.");
	}

	private async unpublish() {
		const album = this.album();
		if (!album?._links.unpublishAlbum.allowed) return;
		await this.api.PhotoGalleryApi.unpublishAlbum(album.id);
		await this.loadAlbum(album.id);
		this.toastService.toast("Publikace zrušena.");
	}

	private async delete() {
		const album = this.album();
		const confirmed = await this.modalService.deleteConfirmationModal(
			`Opravdu chcete smazat album ${album?.name}?`,
			{
				header: "Smazat album?",
			},
		);
		if (confirmed) await this.deleteConfirmed();
	}

	private async deleteConfirmed() {
		const album = this.album();
		if (!album) return;

		await this.api.PhotoGalleryApi.deleteAlbum(album.id);

		this.toastService.toast("Smazáno.");
		this.router.navigate(["/galerie/alba"], { relativeTo: this.route, replaceUrl: true });
	}

	private open() {
		const album = this.album();
		if (!album) return;
		window.open("https://bosan.cz/fotogalerie/" + album.id);
	}

	private download() {
		const album = this.album();
		if (!album) return;
		window.location.href = `${this.config.apiRoot}api/albums/${album.id}/download`;
	}

	private getAlbumActions(album: SDK.AlbumResponseWithLinks): Action[] {
		return [
			{
				text: "Publikovat",
				icon: "eye-outline",
				hidden: !album._links.publishAlbum.applicable,
				disabled: !album._links.publishAlbum.allowed,
				handler: () => this.publish(),
			},
			{
				text: "Otevřít na webu",
				icon: "open-outline",
				color: "success",
				hidden: album.status !== "public",
				handler: () => this.open(),
			},
			{
				text: "Stáhnout album",
				icon: "download-outline",
				hidden: !this.photos()?.length,
				disabled: !album._links.downloadAlbumPhotos.allowed,
				handler: () => this.download(),
			},
			{
				text: "Zrušit publikaci",
				icon: "eye-off-outline",
				hidden: !album._links.unpublishAlbum.applicable,
				disabled: !album._links.unpublishAlbum.allowed,
				handler: () => this.unpublish(),
			},
			{
				text: "Smazat album",
				role: "destructive",
				icon: "trash",
				color: "danger",
				hidden: !album._links.deleteAlbum.applicable,
				disabled: !album._links.deleteAlbum.allowed,
				handler: () => this.delete(),
			},
		];
	}
}
