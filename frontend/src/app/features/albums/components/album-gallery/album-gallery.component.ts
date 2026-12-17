import { Component, computed, inject, input, output, signal } from "@angular/core";
import { IonButton, IonCheckbox, IonChip, IonIcon } from "@ionic/angular/standalone";
import { addIcons } from "ionicons";
import {
	checkmarkOutline,
	closeOutline,
	cloudUploadOutline,
	createOutline,
	eyeOutline,
	imageOutline,
	scanOutline,
	swapVerticalOutline,
	textOutline,
	trashOutline,
} from "ionicons/icons";
import { PlatformService } from "src/app/core/services/platform.service";
import { PhotoGalleryComponent } from "src/app/shared/components/photo-gallery/photo-gallery.component";
import { SDK } from "src/sdk";
import { PhotoListComponent } from "../photo-list/photo-list.component";

@Component({
	selector: "bo-album-gallery",
	templateUrl: "./album-gallery.component.html",
	styleUrls: ["./album-gallery.component.scss"],

	host: {
		"[class.drag-over]": "dragOver()",
		"(dragover)": "onDragOver($event)",
		"(dragleave)": "onDragLeave($event)",
		"(drop)": "onDrop($event)",
		"(document:dragstart)": "pageDrag = true",
		"(document:dragend)": "pageDrag = false",
	},
	imports: [IonButton, IonCheckbox, IonChip, IonIcon, PhotoGalleryComponent, PhotoListComponent],
})
export class AlbumGalleryComponent {
	photos = input<SDK.PhotoResponseWithLinks[] | undefined>(undefined);
	view = input<"gallery" | "manage">("gallery");
	selecting = input<boolean>(false);
	selectedPhotos = input<SDK.PhotoResponseWithLinks[]>([]);
	editingCaptions = input<boolean>(false);
	captionDrafts = input<Record<number, string>>({});
	changedCaptions = input<number>(0);
	savingCaptions = input<boolean>(false);
	canReviewFaces = input<boolean>(false);

	filesSelected = output<File[]>();
	reviewFaces = output<void>();
	viewChange = output<"gallery" | "manage">();
	sort = output<void>();
	selectingStart = output<void>();
	selectingCancel = output<void>();
	deleteSelected = output<void>();
	selectedPhotosChange = output<SDK.PhotoResponseWithLinks[]>();
	captionsStart = output<void>();
	captionsCancel = output<void>();
	captionsSave = output<void>();
	captionChange = output<{ photo: SDK.PhotoResponseWithLinks; caption: string }>();
	reorder = output<SDK.PhotoResponseWithLinks[]>();
	photoClick = output<SDK.PhotoResponseWithLinks>();
	listClick = output<CustomEvent<SDK.PhotoResponseWithLinks | undefined>>();
	longPress = output<SDK.PhotoResponseWithLinks>();

	activeTag = signal<string | null>(null);

	dragOver = signal(false);

	protected pageDrag = false;

	isMobile = inject(PlatformService).isMobile.value;

	allTags = computed(() => {
		const seen = new Set<string>();
		for (const photo of this.photos() ?? []) {
			for (const tag of photo.tags ?? []) seen.add(tag);
		}
		return [...seen];
	});

	effectiveTag = computed(() => {
		const tag = this.activeTag();
		return tag && this.allTags().includes(tag) ? tag : null;
	});

	displayPhotos = computed(() => {
		const photos = this.photos();
		const tag = this.effectiveTag();
		if (!photos || this.view() !== "gallery" || !tag) return photos;
		return photos.filter((photo) => photo.tags?.includes(tag));
	});

	allSelected = computed(() => {
		const count = this.photos()?.length ?? 0;
		return count > 0 && this.selectedPhotos().length === count;
	});

	toggleSelectAll(checked: boolean) {
		this.selectedPhotosChange.emit(checked ? [...(this.photos() ?? [])] : []);
	}

	selectTag(tag: string | null) {
		this.activeTag.set(tag);
	}

	toggleTag(tag: string) {
		this.activeTag.set(this.effectiveTag() === tag ? null : tag);
	}

	selectFiles(input: HTMLInputElement) {
		const files = Array.from(input.files ?? []);
		input.value = "";
		if (files.length) this.filesSelected.emit(files);
	}

	private isFileDrag(event: DragEvent) {
		return !this.pageDrag && !!event.dataTransfer?.types.includes("Files");
	}

	onDragOver(event: DragEvent) {
		if (!this.isFileDrag(event) || !event.dataTransfer) return;
		event.preventDefault();
		event.dataTransfer.dropEffect = "copy";
		this.dragOver.set(true);
	}

	onDragLeave(event: DragEvent) {
		if (!(event.currentTarget as Element).contains(event.relatedTarget as Node | null)) this.dragOver.set(false);
	}

	onDrop(event: DragEvent) {
		if (!this.isFileDrag(event) || !event.dataTransfer) return;
		event.preventDefault();
		this.dragOver.set(false);
		const files = Array.from(event.dataTransfer.files);
		if (files.length) this.filesSelected.emit(files);
	}

	constructor() {
		addIcons({
			cloudUploadOutline,
			trashOutline,
			swapVerticalOutline,
			closeOutline,
			createOutline,
			eyeOutline,
			imageOutline,
			textOutline,
			scanOutline,
			checkmarkOutline,
		});
	}
}
