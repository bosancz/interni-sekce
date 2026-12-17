import { DatePipe, DecimalPipe } from "@angular/common";
import {
	afterNextRender,
	Component,
	computed,
	effect,
	ElementRef,
	HostListener,
	inject,
	Injector,
	Input,
	OnDestroy,
	OnInit,
	signal,
	untracked,
	ViewChild,
} from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { FormsModule } from "@angular/forms";
import { Router } from "@angular/router";
import {
	IonButton,
	IonButtons,
	IonChip,
	IonContent,
	IonIcon,
	IonInput,
	IonInput as IonInputStandalone,
	IonItem,
	IonLabel,
	IonList,
	IonPopover,
	IonSpinner,
	IonTitle,
	IonToolbar,
	ModalController,
} from "@ionic/angular/standalone";
import { addIcons } from "ionicons";
import {
	addOutline,
	albumsOutline,
	checkmarkCircleOutline,
	checkmarkOutline,
	chevronBackOutline,
	chevronForwardOutline,
	closeCircleOutline,
	closeOutline,
	createOutline,
	downloadOutline,
	happyOutline,
	helpCircleOutline,
	imageOutline,
	informationCircleOutline,
	mapOutline,
	personAddOutline,
	peopleOutline,
	personCircleOutline,
	personOutline,
	pricetagOutline,
	refreshOutline,
	arrowUndoOutline,
	sparklesOutline,
	trashOutline,
	star,
	starOutline,
} from "ionicons/icons";
import { ApiService } from "src/app/core/services/api.service";
import { Config } from "src/config";
import { PlatformService } from "src/app/core/services/platform.service";
import { ModalService } from "src/app/core/services/modal.service";
import { ToastService } from "src/app/core/services/toast.service";
import { UserSettingsService } from "src/app/core/services/user-settings.service";
import { UserService } from "src/app/core/services/user.service";
import { MemberSelectorModalComponent } from "src/app/features/events/components/member-selector-modal/member-selector-modal.component";
import { TooltipDirective } from "src/app/shared/directives/tooltip.directive";
import { PhotoImageUrlPipe } from "src/app/shared/pipes/photo-image-url.pipe";
import { FACE_EMOTIONS, faceEmotionLabel } from "src/helpers/face-emotions";
import {
	formatExifAperture,
	formatExifCoordinates,
	formatExifExposureBias,
	formatExifExposureTime,
	formatExifFocalLength,
	getExifCamera,
	getExifMapUrl,
} from "src/helpers/photo-exif";
import { SDK } from "src/sdk";
import { PhotoTagsEditorComponent } from "../photo-tags-editor/photo-tags-editor.component";
import { getMemberName } from "src/helpers/member-name";
import { MemberNamePipe } from "src/app/shared/pipes/member-name.pipe";

interface Point {
	x: number;
	y: number;
}

interface Zoom {
	scale: number;
	x: number;
	y: number;
}

type Gesture =
	| {
			type: "single";
			start: Point;
			startZoom: Zoom;
			pointerType: string;
			moved: boolean;
			axis?: "x" | "y";
			last: Point & { time: number };
			velocityX: number;
			face?: HTMLElement;
	  }
	| { type: "pinch"; startDistance: number; startMid: Point; startZoom: Zoom };

interface Slide {
	photo: SDK.PhotoResponseWithLinks;
	offset: number;
}

const MAX_ZOOM = 6;
const DOUBLE_TAP_ZOOM = 2.5;
const KEYBOARD_ZOOM_STEP = 1.5;
const DOUBLE_TAP_DELAY_MS = 300;
const TAP_TOLERANCE_PX = 10;
const DOUBLE_TAP_DISTANCE_PX = 30;
const SLIDE_GAP_PX = 16;
const SLIDE_COMMIT_RATIO = 0.25;
const SLIDE_COMMIT_VELOCITY = 0.3;
const SLIDE_EDGE_RESISTANCE = 0.3;
const SLIDE_ANIMATION_FALLBACK_MS = 400;

const MAX_PEOPLE_CHIPS = 3;
const PEOPLE_SUMMARY_NAMES = 2;
const MAX_VISIBLE_TAGS = 3;

function isTextInput(target: EventTarget | null) {
	return target instanceof HTMLElement && (target.isContentEditable || !!target.closest("input, textarea"));
}

@Component({
	selector: "bo-photo-viewer",
	templateUrl: "./photo-viewer.component.html",
	styleUrls: ["./photo-viewer.component.scss"],

	imports: [
		FormsModule,
		DatePipe,
		DecimalPipe,
		IonContent,
		IonToolbar,
		IonButtons,
		IonButton,
		IonPopover,
		IonList,
		IonItem,
		IonLabel,
		IonInputStandalone,
		IonIcon,
		IonChip,
		IonSpinner,
		IonTitle,
		PhotoImageUrlPipe,
		MemberNamePipe,
		TooltipDirective,
		PhotoTagsEditorComponent,
	],
})
export class PhotoViewerComponent implements OnInit, OnDestroy {
	photo = signal<SDK.PhotoResponseWithLinks | undefined>(undefined);
	@Input() photos!: SDK.PhotoResponseWithLinks[];
	@Input() startPhoto?: SDK.PhotoResponseWithLinks;

	albumTags = signal<string[]>([]);

	failedPhotoIds = signal(new Set<number>());

	editingCaption = signal(false);

	rotating = signal(false);
	editVisible = signal(false);
	canEdit = computed(() => !!this.photo()?._links.rotatePhoto?.allowed);

	currentIndex = signal(0);

	private photosVersion = signal(0);

	slides = computed<Slide[]>(() => {
		this.photosVersion();
		const index = this.currentIndex();
		const slides: Slide[] = [];
		for (let offset = -1; offset <= 1; offset++) {
			const photo = this.photos[index + offset];
			if (photo) slides.push({ photo, offset });
		}
		return slides;
	});

	slideGap = SLIDE_GAP_PX;
	stripOffset = signal(0);
	stripAnimated = signal(false);
	private pendingSlide?: { direction: number; timeout: ReturnType<typeof setTimeout> };

	controlsVisible = signal(true);

	isLg = toSignal(this.platformService.isLg, { initialValue: this.platformService.isLg.value });

	zoom = signal<Zoom>({ scale: 1, x: 0, y: 0 });
	zoomed = computed(() => this.zoom().scale > 1.01);
	zoomTransform = computed(() => {
		const zoom = this.zoom();
		return `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})`;
	});
	zoomAnimated = signal(false);
	dragging = signal(false);
	hiResRequested = signal(false);
	hiResLoaded = signal(false);

	private pointers = new Map<number, Point>();
	private gesture?: Gesture;
	private lastTap?: { point: Point; time: number };
	private tapTimeout?: ReturnType<typeof setTimeout>;

	private viewer?: ElementRef<HTMLElement>;
	private injector = inject(Injector);

	@ViewChild("viewer") set viewerRef(ref: ElementRef<HTMLElement> | undefined) {
		if (this.viewer) this.resizeObserver.unobserve(this.viewer.nativeElement);
		this.viewer = ref;
		if (ref) this.resizeObserver.observe(ref.nativeElement);
	}

	@ViewChild("captionInput") captionInput!: IonInput;

	faces = signal<SDK.PhotoFaceResponseWithLinks[]>([]);
	categories = signal<SDK.PhotoCategoryOfPhotoResponse[]>([]);
	assignedFaces = computed(() => this.faces().filter((face) => face.member));
	sortedAssignedFaces = computed(() =>
		[...this.assignedFaces()].sort((a, b) => Number(a.assignment === "auto") - Number(b.assignment === "auto")),
	);
	uncertainFacesCount = computed(() => this.assignedFaces().filter((face) => face.assignment === "auto").length);
	peopleSummary = computed(() =>
		this.sortedAssignedFaces()
			.slice(0, PEOPLE_SUMMARY_NAMES)
			.map((face) => getMemberName(face.member) + (face.assignment === "auto" ? "?" : ""))
			.join(", "),
	);
	peopleCountLabel = computed(() => {
		const count = this.assignedFaces().length;
		if (count === 1) return "člověk";
		if (count >= 2 && count <= 4) return "lidé";
		return "lidí";
	});
	maxPeopleChips = MAX_PEOPLE_CHIPS;
	peopleSummaryNames = PEOPLE_SUMMARY_NAMES;
	peoplePopoverOpen = signal(false);
	peoplePopoverEvent = signal<Event | undefined>(undefined);
	private peoplePopoverAnchor?: HTMLElement;
	private pendingPopoverFace?: SDK.PhotoFaceResponseWithLinks;

	photoDownloadUrl = computed(() => {
		const photo = this.photo();
		return photo ? `${this.config.apiRoot}api/photos/${photo.id}/download` : undefined;
	});

	photoTags = computed(() => this.photo()?.tags ?? []);
	visibleTags = computed(() => this.photoTags().slice(0, MAX_VISIBLE_TAGS));
	hiddenTagsCount = computed(() => Math.max(0, this.photoTags().length - MAX_VISIBLE_TAGS));
	tagsPopoverOpen = signal(false);
	tagsPopoverEvent = signal<Event | undefined>(undefined);
	private userSettings = inject(UserSettingsService);
	private userService = inject(UserService);
	private photoFacesVisible = this.userSettings.watch("photoFacesVisible");
	facesVisible = computed(() => this.photoFacesVisible() ?? false);
	private photoInfoVisible = this.userSettings.watch("photoInfoVisible");
	infoVisible = computed(() => this.photoInfoVisible() ?? false);

	private exifCache = new Map<number, SDK.PhotoExifResponse | null>();
	exif = signal<SDK.PhotoExifResponse | null | undefined>(undefined);
	exifInfo = computed(() => {
		const exif = this.exif();
		if (!exif) return null;

		const info = {
			camera: getExifCamera(exif),
			lens: exif.lensModel ?? null,
			software: exif.software ?? null,
			aperture: exif.fNumber ? formatExifAperture(exif.fNumber) : null,
			exposureTime: exif.exposureTime ? formatExifExposureTime(exif.exposureTime) : null,
			iso: exif.iso ? `ISO ${exif.iso}` : null,
			focalLength: formatExifFocalLength(exif),
			exposureBias: exif.exposureBias != null ? formatExifExposureBias(exif.exposureBias) : null,
			flash: exif.flash == null ? null : exif.flash ? "Ano" : "Ne",
			position:
				exif.latitude != null && exif.longitude != null
					? {
							label: formatExifCoordinates(exif.latitude, exif.longitude),
							url: getExifMapUrl(exif.latitude, exif.longitude),
							altitude: exif.altitude != null ? `${Math.round(exif.altitude)} m n. m.` : null,
						}
					: null,
		};
		const hasCamera = !!(info.camera || info.lens || info.software);
		const hasExposure = !!(
			info.aperture ||
			info.exposureTime ||
			info.iso ||
			info.focalLength ||
			info.exposureBias ||
			info.flash
		);
		return { ...info, hasCamera, hasExposure, empty: !hasCamera && !hasExposure && !info.position };
	});
	imageRect = signal<{ left: number; top: number; width: number; height: number } | null>(null);
	facesRect = computed(() => {
		const rect = this.imageRect();
		if (!rect) return null;
		const zoom = this.zoom();
		return {
			left: zoom.x + rect.left * zoom.scale,
			top: zoom.y + rect.top * zoom.scale,
			width: rect.width * zoom.scale,
			height: rect.height * zoom.scale,
		};
	});

	faceMenuOpen = signal(false);
	faceMenuEvent = signal<Event | undefined>(undefined);
	selectedFace = signal<SDK.PhotoFaceResponseWithLinks | undefined>(undefined);
	faceSuggestions = signal<SDK.PhotoFaceSuggestionResponse[]>([]);
	faceSuggestionsLoading = signal(false);

	faceEmotions = FACE_EMOTIONS;
	faceEmotionLabel = faceEmotionLabel;

	private resizeObserver = new ResizeObserver(() => this.measureImage());

	constructor(
		private elementRef: ElementRef<HTMLElement>,
		private modalController: ModalController,
		private api: ApiService,
		private toastService: ToastService,
		private router: Router,
		private platformService: PlatformService,
		private modalService: ModalService,
		private config: Config,
	) {
		addIcons({
			addOutline,
			albumsOutline,
			checkmarkCircleOutline,
			helpCircleOutline,
			sparklesOutline,
			closeCircleOutline,
			happyOutline,
			personAddOutline,
			peopleOutline,
			personCircleOutline,
			personOutline,
			pricetagOutline,
			refreshOutline,
			arrowUndoOutline,
			trashOutline,
			createOutline,
			downloadOutline,
			checkmarkOutline,
			chevronBackOutline,
			chevronForwardOutline,
			imageOutline,
			informationCircleOutline,
			closeOutline,
			mapOutline,
			star,
			starOutline,
		});

		effect(() => {
			const photo = this.photo();
			if (!photo || !this.infoVisible() || this.editVisible()) return;
			untracked(() => this.loadExif(photo));
		});
	}

	ngOnInit(): void {
		const modal = this.elementRef.nativeElement.closest("ion-modal");
		if (modal)
			modal.canDismiss = async (_data?: unknown, role?: string) =>
				role !== "backdrop" || this.canBackdropDismiss();
		this.rebuildAlbumTags();

		let index = this.photos.findIndex((item) => item.id === this.startPhoto?.id);
		if (index === -1) index = 0;

		this.openPhoto(index);
	}

	ngOnDestroy(): void {
		this.resizeObserver.disconnect();
		clearTimeout(this.tapTimeout);
		clearTimeout(this.pendingSlide?.timeout);
	}

	measureImage() {
		const image = this.viewer?.nativeElement.querySelector<HTMLImageElement>(".slide.current img.image");
		if (!image || !image.complete || !image.naturalWidth) {
			this.imageRect.set(null);
			return null;
		}

		const rect = {
			left: image.offsetLeft,
			top: image.offsetTop,
			width: image.offsetWidth,
			height: image.offsetHeight,
		};
		this.imageRect.set(rect);
		this.zoom.set(this.clampZoom(this.zoom(), rect));
		return rect;
	}

	onSlideLoad(photo: SDK.PhotoResponseWithLinks) {
		if (photo.id === this.photo()?.id) this.measureImage();
	}

	onSlideError(photo: SDK.PhotoResponseWithLinks) {
		this.failedPhotoIds.update((ids) => new Set(ids).add(photo.id));
	}

	toggleFaces() {
		this.userSettings.set("photoFacesVisible", !this.facesVisible());
	}

	toggleEdit() {
		this.editVisible.update((visible) => !visible);
	}

	toggleInfo() {
		if (this.editVisible()) {
			this.editVisible.set(false);
			if (!this.infoVisible()) this.userSettings.set("photoInfoVisible", true);
			return;
		}
		this.userSettings.set("photoInfoVisible", !this.infoVisible());
	}

	private async loadExif(photo: SDK.PhotoResponseWithLinks) {
		if (this.exifCache.has(photo.id)) {
			this.exif.set(this.exifCache.get(photo.id));
			return;
		}

		this.exif.set(undefined);
		if (!photo._links.getPhotoExif?.allowed) {
			this.exif.set(null);
			return;
		}

		let exif: SDK.PhotoExifResponse | null;
		try {
			exif = await this.api.PhotoGalleryApi.getPhotoExif(photo.id).then((res) => res.data);
			this.exifCache.set(photo.id, exif);
		} catch {
			exif = null;
		}
		if (this.photo()?.id === photo.id) this.exif.set(exif);
	}

	private async loadFaces(photo: SDK.PhotoResponseWithLinks) {
		this.faces.set([]);
		if (!photo._links.listPhotoFaces.allowed) return;

		try {
			const faces = await this.api.PhotoGalleryApi.listPhotoFaces(photo.id).then((res) => res.data);
			if (this.photo()?.id === photo.id) this.faces.set(faces);
		} catch {
			this.toastService.toast("Nepodařilo se načíst obličeje.", { color: "warning" });
		}
	}

	private async loadCategories(photo: SDK.PhotoResponseWithLinks) {
		this.categories.set([]);
		if (!photo._links.listPhotoCategoriesOfPhoto?.allowed) return;

		try {
			const categories = await this.api.PhotoGalleryApi.listPhotoCategoriesOfPhoto(photo.id).then(
				(res) => res.data,
			);
			if (this.photo()?.id === photo.id) this.categories.set(categories);
		} catch {
			this.categories.set([]);
		}
	}

	async openAlbum(albumId: number) {
		const modal = await this.modalController.getTop();
		if (modal) await this.modalService.dismissAndNavigate(modal, ["/galerie/alba", albumId]);
		else await this.router.navigate(["/galerie/alba", albumId]);
	}

	async openCategory(categoryId: number) {
		const modal = await this.modalController.getTop();
		const extras = { queryParams: { kategorie: categoryId } };
		if (modal) await this.modalService.dismissAndNavigate(modal, ["/galerie/fotky"], extras);
		else await this.router.navigate(["/galerie/fotky"], extras);
	}

	openPeoplePopover(event: Event) {
		event.stopPropagation();
		this.peoplePopoverAnchor = event.currentTarget as HTMLElement;
		this.peoplePopoverEvent.set(event);
		this.peoplePopoverOpen.set(true);
	}

	selectPersonFromPopover(face: SDK.PhotoFaceResponseWithLinks) {
		this.pendingPopoverFace = face;
		this.peoplePopoverOpen.set(false);
	}

	onPeoplePopoverDismiss() {
		this.peoplePopoverOpen.set(false);
		const face = this.pendingPopoverFace;
		this.pendingPopoverFace = undefined;
		const anchor = this.peoplePopoverAnchor;
		if (!face || !anchor?.isConnected) return;
		this.openFaceMenu(new CustomEvent("click", { detail: { ionShadowTarget: anchor } }), face);
	}

	openTagsPopover(event: Event) {
		event.stopPropagation();
		this.tagsPopoverEvent.set(event);
		this.tagsPopoverOpen.set(true);
	}

	openFaceMenu(event: Event, face: SDK.PhotoFaceResponseWithLinks) {
		event.stopPropagation();
		this.selectedFace.set(face);
		this.faceMenuEvent.set(event);
		this.faceMenuOpen.set(true);
		this.loadFaceSuggestions(face);
	}

	private async loadFaceSuggestions(face: SDK.PhotoFaceResponseWithLinks) {
		this.faceSuggestions.set([]);
		if (face.member || !face._links.listPhotoFaceSuggestions.allowed) return;

		this.faceSuggestionsLoading.set(true);
		try {
			const suggestions = await this.api.PhotoGalleryApi.listPhotoFaceSuggestions(face.photoId, face.id).then(
				(res) => res.data,
			);
			if (this.selectedFace()?.id === face.id) this.faceSuggestions.set(suggestions);
		} catch {
			if (this.selectedFace()?.id === face.id) this.faceSuggestions.set([]);
		} finally {
			if (this.selectedFace()?.id === face.id) this.faceSuggestionsLoading.set(false);
		}
	}

	async acceptSuggestion(face: SDK.PhotoFaceResponseWithLinks, suggestion: SDK.PhotoFaceSuggestionResponse) {
		this.faceMenuOpen.set(false);
		await this.updateFace(face, suggestion.member.id);
	}

	async assignFace(face: SDK.PhotoFaceResponseWithLinks) {
		this.faceMenuOpen.set(false);

		const member = await this.modalService.componentModal(
			MemberSelectorModalComponent,
			{ title: "Kdo je na fotce?", subtitle: "Vyber člověka, kterému obličej patří.", allowCreate: true },
			{ cssClass: "dialog-picker" },
		);
		if (!member) return;

		await this.updateFace(face, member.id);
	}

	matchScoreLabel(face: SDK.PhotoFaceResponseWithLinks) {
		return face.matchScore !== null && face.matchScore !== undefined
			? ` (shoda ${Math.round(face.matchScore * 100)} %)`
			: "";
	}

	async confirmFace(face: SDK.PhotoFaceResponseWithLinks) {
		this.faceMenuOpen.set(false);
		if (face.memberId) await this.updateFace(face, face.memberId);
	}

	async unassignFace(face: SDK.PhotoFaceResponseWithLinks) {
		this.faceMenuOpen.set(false);
		await this.updateFace(face, null);
	}

	private async updateFace(face: SDK.PhotoFaceResponseWithLinks, memberId: number | null) {
		const photo = this.photo();

		try {
			await this.api.PhotoGalleryApi.updatePhotoFace(face.photoId, face.id, { memberId });
		} catch {
			this.toastService.toast("Nepodařilo se uložit, kdo je na fotce.", { color: "warning" });
			return;
		}

		if (photo) await this.loadFaces(photo);
	}

	async deleteFace(face: SDK.PhotoFaceResponseWithLinks) {
		this.faceMenuOpen.set(false);

		const confirmed = await this.modalService.deleteConfirmationModal(
			"Označený výřez se z fotky odebere. Použij, když na něm žádný obličej není.",
			{ header: "Není to obličej?", buttonText: "Odebrat" },
		);
		if (!confirmed) return;

		try {
			await this.api.PhotoGalleryApi.deletePhotoFace(face.photoId, face.id);
		} catch {
			this.toastService.toast("Obličej se nepodařilo odebrat.", { color: "warning" });
			return;
		}

		this.faces.update((faces) => faces.filter((item) => item.id !== face.id));
	}

	profilePhotoLabel(face: SDK.PhotoFaceResponseWithLinks) {
		const member = face.member;
		if (!member) return "";
		const isCurrent = member.profilePhotoFaceId === face.id;
		if (member.id === this.userService.myMemberId()) {
			return isCurrent ? "Už je mou profilovkou" : "Nastavit jako mou profilovku";
		}
		return isCurrent
			? `Už je profilovkou (${getMemberName(member)})`
			: `Nastavit jako profilovku (${getMemberName(member)})`;
	}

	async setProfilePhoto(face: SDK.PhotoFaceResponseWithLinks) {
		this.faceMenuOpen.set(false);
		const member = face.member;
		if (!member?._links.updateMemberProfilePhoto.allowed) return;

		try {
			await this.api.MembersApi.updateMemberProfilePhoto(member.id, { faceId: face.id });
		} catch {
			this.toastService.toast("Profilovou fotku se nepodařilo uložit.", { color: "danger" });
			return;
		}

		this.toastService.toast("Profilová fotka uložena.");

		const photo = this.photo();
		if (photo) await this.loadFaces(photo);
	}

	async openMember(memberId: number) {
		this.faceMenuOpen.set(false);
		const modal = await this.modalController.getTop();
		if (modal) await this.modalService.dismissAndNavigate(modal, ["/databaze/clenove", memberId]);
		else await this.router.navigate(["/databaze/clenove", memberId]);
	}

	private rebuildAlbumTags() {
		const seen = new Set<string>();
		for (const photo of this.photos) {
			for (const tag of photo.tags ?? []) seen.add(tag);
		}
		this.albumTags.set([...seen]);
	}

	private pressedKeys = new Set<string>();

	@HostListener("document:keydown", ["$event"])
	onKeyDown(event: KeyboardEvent) {
		if (this.isTopOverlay()) this.pressedKeys.add(event.code);
		else this.pressedKeys.delete(event.code);
	}

	private canBackdropDismiss() {
		return !this.zoomed() && !this.editingCaption() && !this.faceMenuOpen();
	}

	private isTopOverlay() {
		const overlays = document.querySelectorAll(
			":is(ion-modal, ion-alert, ion-popover, ion-action-sheet, ion-loading, ion-picker-legacy):not(.overlay-hidden)",
		);
		const top = overlays.item(overlays.length - 1);
		return top ? top === this.elementRef.nativeElement.closest("ion-modal") : true;
	}

	@HostListener("document:keyup", ["$event"])
	onKeyUp(event: KeyboardEvent) {
		if (!this.pressedKeys.delete(event.code)) return;

		if (!this.editingCaption() && !this.faceMenuOpen()) {
			switch (event.key) {
				case "+":
					return this.zoomAtCenter(this.zoom().scale * KEYBOARD_ZOOM_STEP);
				case "-":
					return this.zoomAtCenter(this.zoom().scale / KEYBOARD_ZOOM_STEP);
				case "0":
					return this.resetZoom(true);
			}
			if (event.code === "Escape" && this.zoomed()) return this.resetZoom(true);
			if (event.code === "KeyI" && !isTextInput(event.target)) return this.toggleInfo();
			if (event.code === "KeyO" && !isTextInput(event.target) && this.photo()?._links.listPhotoFaces.allowed)
				return this.toggleFaces();

			switch (event.code) {
				case "ArrowLeft":
					return this.previousPhoto();
				case "ArrowRight":
					return this.nextPhoto();
				case "Home":
					return this.openPhoto(0);
				case "End":
					return this.openPhoto(this.photos.length - 1);
				case "Enter":
					return this.editCaption();
			}
		} else {
			switch (event.code) {
				case "Escape":
					return this.cancelEditingCaption();
			}
		}
	}

	nextPhoto() {
		this.slideTo(1);
	}

	previousPhoto() {
		this.slideTo(-1);
	}

	private slideTo(direction: number) {
		this.finishSlide();
		const viewer = this.viewer?.nativeElement;
		if (!this.photos[this.currentIndex() + direction]) {
			this.snapBack();
			return;
		}
		if (!viewer) {
			this.openPhoto(this.currentIndex() + direction);
			return;
		}

		this.stripAnimated.set(true);
		this.stripOffset.set(-direction * (viewer.clientWidth + SLIDE_GAP_PX));
		this.pendingSlide = {
			direction,
			timeout: setTimeout(() => this.finishSlide(), SLIDE_ANIMATION_FALLBACK_MS),
		};
	}

	onStripTransitionEnd(event: TransitionEvent) {
		if (event.target !== event.currentTarget || event.propertyName !== "transform") return;
		if (this.pendingSlide) this.finishSlide();
		else this.stripAnimated.set(false);
	}

	private finishSlide() {
		const pending = this.pendingSlide;
		if (!pending) return;
		this.pendingSlide = undefined;
		clearTimeout(pending.timeout);
		this.stripAnimated.set(false);
		this.stripOffset.set(0);
		this.openPhoto(this.currentIndex() + pending.direction);
	}

	private snapBack() {
		if (this.stripOffset() === 0) return;
		this.stripAnimated.set(true);
		this.stripOffset.set(0);
	}

	onPointerDown(event: PointerEvent) {
		if (event.pointerType === "mouse" && event.button !== 0) return;
		if ((event.target as Element).closest("ion-button, .title-badge")) return;

		this.finishSlide();
		this.viewer?.nativeElement.setPointerCapture(event.pointerId);
		this.pointers.set(event.pointerId, this.viewerPoint(event));
		this.zoomAnimated.set(false);
		this.stripAnimated.set(false);
		this.startGesture(
			event.pointerType,
			false,
			(event.target as Element).closest<HTMLElement>(".face") ?? undefined,
		);
	}

	onPointerMove(event: PointerEvent) {
		if (!this.pointers.has(event.pointerId)) return;
		this.pointers.set(event.pointerId, this.viewerPoint(event));

		const gesture = this.gesture;
		if (!gesture) return;

		if (gesture.type === "pinch") {
			const [a, b] = [...this.pointers.values()];
			if (!b) return;
			const { startZoom, startMid } = gesture;
			const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
			const scale = this.clampScale((startZoom.scale * Math.hypot(a.x - b.x, a.y - b.y)) / gesture.startDistance);
			this.setZoom({
				scale,
				x: mid.x - ((startMid.x - startZoom.x) / startZoom.scale) * scale,
				y: mid.y - ((startMid.y - startZoom.y) / startZoom.scale) * scale,
			});
			return;
		}

		const point = this.pointers.get(event.pointerId)!;
		const dx = point.x - gesture.start.x;
		const dy = point.y - gesture.start.y;
		if (!gesture.moved && Math.hypot(dx, dy) > TAP_TOLERANCE_PX) {
			gesture.moved = true;
			gesture.axis = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
		}

		const now = performance.now();
		const dt = now - gesture.last.time;
		if (dt > 0) gesture.velocityX = 0.8 * ((point.x - gesture.last.x) / dt) + 0.2 * gesture.velocityX;
		gesture.last = { ...point, time: now };

		if (!gesture.moved) return;

		if (gesture.startZoom.scale > 1) {
			this.dragging.set(true);
			this.setZoom({ ...gesture.startZoom, x: gesture.startZoom.x + dx, y: gesture.startZoom.y + dy });
		} else if (gesture.axis === "x") {
			const hasNeighbour = !!this.photos[this.currentIndex() + (dx < 0 ? 1 : -1)];
			this.stripOffset.set(hasNeighbour ? dx : dx * SLIDE_EDGE_RESISTANCE);
		}
	}

	onPointerUp(event: PointerEvent) {
		const point = this.pointers.get(event.pointerId);
		if (!point || !this.pointers.delete(event.pointerId)) return;

		const gesture = this.gesture;
		this.gesture = undefined;
		this.dragging.set(false);

		if (!gesture) return;

		if (gesture.type === "pinch") {
			if (this.pointers.size) this.startGesture(event.pointerType, true);
			else if (this.zoom().scale < 1.05) this.resetZoom(true);
			return;
		}

		if (!gesture.moved) {
			this.snapBack();
			this.onTap(point, gesture.pointerType, gesture.face);
			return;
		}

		if (gesture.startZoom.scale > 1 || gesture.axis !== "x") {
			this.snapBack();
			return;
		}

		const dx = point.x - gesture.start.x;
		const width = this.viewer?.nativeElement.clientWidth ?? 0;
		const direction = dx < 0 ? 1 : -1;
		const flung =
			Math.abs(gesture.velocityX) > SLIDE_COMMIT_VELOCITY && Math.sign(gesture.velocityX) === -direction;
		if (Math.abs(dx) > width * SLIDE_COMMIT_RATIO || flung) this.slideTo(direction);
		else this.snapBack();
	}

	onPointerCancel(event: PointerEvent) {
		this.pointers.delete(event.pointerId);
		this.gesture = undefined;
		this.dragging.set(false);
		this.snapBack();
	}

	onWheel(event: WheelEvent) {
		event.preventDefault();
		const delta = event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1);
		this.zoomAnimated.set(false);
		this.zoomAt(this.viewerPoint(event), this.zoom().scale * Math.exp(-delta * (event.ctrlKey ? 0.01 : 0.002)));
	}

	private startGesture(pointerType: string, moved = false, face?: HTMLElement) {
		const points = [...this.pointers.values()];

		if (points.length >= 2) {
			const [a, b] = points;
			this.stripOffset.set(0);
			clearTimeout(this.tapTimeout);
			this.lastTap = undefined;
			this.gesture = {
				type: "pinch",
				startDistance: Math.max(Math.hypot(a.x - b.x, a.y - b.y), 1),
				startMid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
				startZoom: this.zoom(),
			};
		} else if (points.length === 1) {
			this.gesture = {
				type: "single",
				start: points[0],
				startZoom: this.zoom(),
				pointerType,
				moved,
				axis: moved ? "y" : undefined,
				last: { ...points[0], time: performance.now() },
				velocityX: 0,
				face,
			};
		}
	}

	private onTap(point: Point, pointerType: string, faceElement?: HTMLElement) {
		const now = Date.now();
		const last = this.lastTap;

		if (
			last &&
			now - last.time < DOUBLE_TAP_DELAY_MS &&
			Math.hypot(point.x - last.point.x, point.y - last.point.y) < DOUBLE_TAP_DISTANCE_PX
		) {
			clearTimeout(this.tapTimeout);
			this.lastTap = undefined;
			if (this.zoomed()) this.resetZoom(true);
			else this.zoomAt(point, DOUBLE_TAP_ZOOM, true);
			return;
		}

		this.lastTap = { point, time: now };

		const face = this.faces().find((item) => String(item.id) === faceElement?.dataset["faceId"]);
		if (!face && pointerType !== "touch") return;

		clearTimeout(this.tapTimeout);
		this.tapTimeout = setTimeout(() => {
			if (face && faceElement?.isConnected) {
				this.openFaceMenu(new CustomEvent("click", { detail: { ionShadowTarget: faceElement } }), face);
			} else if (!this.editingCaption()) {
				this.controlsVisible.update((visible) => !visible);
			}
		}, DOUBLE_TAP_DELAY_MS);
	}

	private viewerPoint(event: MouseEvent): Point {
		const rect = this.viewer?.nativeElement.getBoundingClientRect();
		return { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) };
	}

	private zoomAtCenter(scale: number) {
		const viewer = this.viewer?.nativeElement;
		if (!viewer) return;
		this.zoomAt({ x: viewer.clientWidth / 2, y: viewer.clientHeight / 2 }, scale, true);
	}

	private zoomAt(point: Point, scale: number, animated = false) {
		const current = this.zoom();
		const next = this.clampScale(scale);
		this.zoomAnimated.set(animated);
		this.setZoom({
			scale: next,
			x: point.x - ((point.x - current.x) * next) / current.scale,
			y: point.y - ((point.y - current.y) * next) / current.scale,
		});
	}

	resetZoom(animated = false) {
		this.zoomAnimated.set(animated);
		this.zoom.set({ scale: 1, x: 0, y: 0 });
	}

	private setZoom(zoom: Zoom) {
		if (zoom.scale > 1) this.hiResRequested.set(true);
		this.zoom.set(this.clampZoom(zoom));
	}

	private clampScale(scale: number) {
		return Math.min(MAX_ZOOM, Math.max(1, scale));
	}

	private clampZoom(zoom: Zoom, rect = this.imageRect() ?? this.measureImage()): Zoom {
		const viewer = this.viewer?.nativeElement;
		if (!rect || !viewer || zoom.scale <= 1) return { scale: 1, x: 0, y: 0 };

		const clampAxis = (offset: number, start: number, size: number, view: number) => {
			const scaled = size * zoom.scale;
			if (scaled <= view) return (view - scaled) / 2 - start * zoom.scale;
			return Math.min(-start * zoom.scale, Math.max(view - (start + size) * zoom.scale, offset));
		};

		return {
			scale: zoom.scale,
			x: clampAxis(zoom.x, rect.left, rect.width, viewer.clientWidth),
			y: clampAxis(zoom.y, rect.top, rect.height, viewer.clientHeight),
		};
	}

	openPhoto(index: number) {
		const photos = this.photos;
		if (index < 0 || index >= photos.length) return;

		const photo = photos[index];
		this.currentIndex.set(index);
		this.resetZoom();
		this.hiResRequested.set(false);
		this.hiResLoaded.set(false);
		this.pointers.clear();
		this.gesture = undefined;
		this.dragging.set(false);
		clearTimeout(this.tapTimeout);
		this.lastTap = undefined;
		this.imageRect.set(null);
		this.photo.set(photo);
		this.loadFaces(photo);
		this.loadCategories(photo);
		afterNextRender({ read: () => this.measureImage() }, { injector: this.injector });

		this.router.navigate([], { queryParams: { photo: photo.id }, queryParamsHandling: "merge", replaceUrl: true });
	}

	editCaption() {
		this.editingCaption.set(true);
		setTimeout(() => this.captionInput?.getInputElement().then((el) => el.focus()));
	}

	cancelEditingCaption() {
		this.editingCaption.set(false);
	}

	async saveCaption(value: string | number | null | undefined) {
		const current = this.photo();
		if (!current) return;

		const caption = value == null || value === "" ? null : String(value);

		try {
			await this.api.PhotoGalleryApi.updatePhoto(current.id, { caption });
		} catch (e) {
			this.toastService.toast("Nepodařilo se uložit popisek.", { color: "warning" });
			return;
		}

		const photo = this.photos.find((item) => item.id === current.id) ?? current;
		photo.caption = caption;
		if (this.photo()?.id === photo.id) this.photo.set({ ...photo });
		this.editingCaption.set(false);
	}

	async toggleTitlePhoto() {
		const photo = this.photo();
		if (!photo) return;

		const isTitle = photo.titlePhoto;
		const photoId = isTitle ? null : photo.id;

		try {
			await this.api.PhotoGalleryApi.setAlbumTitlePhoto(photo.albumId, { photoId });
		} catch (e) {
			this.toastService.toast("Nepodařilo se uložit titulní fotku.", { color: "warning" });
			return;
		}

		for (const item of this.photos) item.titlePhoto = !isTitle && item.id === photo.id;

		this.photo.set({ ...photo, titlePhoto: !isTitle });

		this.toastService.toast(isTitle ? "Odebráno z titulní fotky." : "Nastaveno jako titulní fotka.");
	}

	async rotate(direction: 1 | -1) {
		const current = this.photo();
		if (!current) return;
		await this.setRotation(((((current.rotation ?? 0) + direction * 90) % 360) + 360) % 360);
	}

	async restoreOriginal() {
		await this.setRotation(0);
	}

	private async setRotation(rotation: number) {
		const current = this.photo();
		if (!current || this.rotating() || !current._links.rotatePhoto?.allowed) return;
		if ((current.rotation ?? 0) === rotation) return;

		this.rotating.set(true);
		let response: SDK.PhotoResponseWithLinks;
		try {
			response = (
				await this.api.PhotoGalleryApi.rotatePhoto(current.id, { rotation: rotation as SDK.PhotoRotationEnum })
			).data;
		} catch (e) {
			this.toastService.toast("Fotku se nepodařilo otočit.", { color: "warning" });
			return;
		} finally {
			this.rotating.set(false);
		}

		const index = this.photos.findIndex((item) => item.id === current.id);
		const source = index === -1 ? current : this.photos[index];
		const updated = { ...source, rotation: response.rotation, width: response.width, height: response.height };
		if (index !== -1) this.photos[index] = updated;
		this.photosVersion.update((version) => version + 1);

		if (this.photo()?.id !== current.id) return;

		this.resetZoom();
		this.hiResRequested.set(false);
		this.hiResLoaded.set(false);
		this.imageRect.set(null);
		this.photo.set(updated);
		this.loadFaces(updated);
	}

	async saveTags(tags: string[]) {
		const current = this.photo();
		if (!current) return;

		const photo = this.photos.find((item) => item.id === current.id) ?? current;
		const previous = photo.tags ?? null;
		const next = tags.length ? tags : null;

		const showing = () => this.photo()?.id === photo.id;
		photo.tags = next;
		if (showing()) this.photo.set({ ...photo });
		this.rebuildAlbumTags();

		try {
			await this.api.PhotoGalleryApi.updatePhoto(photo.id, { tags: next });
		} catch (e) {
			this.toastService.toast("Nepodařilo se uložit štítky.", { color: "warning" });
			photo.tags = previous;
			if (showing()) this.photo.set({ ...photo });
			this.rebuildAlbumTags();
		}
	}

	async close() {
		await this.modalController.dismiss();
	}

	async delete(photo: SDK.PhotoResponseWithLinks) {
		const confirmed = await this.modalService.deleteConfirmationModal("Fotku půjde obnovit ze smazaných fotek.", {
			header: "Smazat fotku?",
		});
		if (confirmed) await this.deleteConfirmed(photo);
	}

	async deleteConfirmed(photo: SDK.PhotoResponseWithLinks) {
		await this.api.PhotoGalleryApi.deletePhoto(photo.id);

		const photos = this.photos;
		const i = photos.findIndex((item) => item.id === photo.id);
		if (i !== -1) photos.splice(i, 1);
		this.photosVersion.update((version) => version + 1);

		if (!photos.length) {
			this.modalController.dismiss({ refresh: true });
			return;
		}

		this.openPhoto(Math.min(i, photos.length - 1));
	}

	getMpix(width: number, height: number) {
		return (width * height) / 1000000;
	}
}
