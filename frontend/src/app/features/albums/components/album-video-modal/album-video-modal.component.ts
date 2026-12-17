import { Component, computed, OnInit, signal } from "@angular/core";
import { IonIcon, ModalController } from "@ionic/angular/standalone";
import { addIcons } from "ionicons";
import { addOutline, closeOutline, logoYoutube } from "ionicons/icons";
import { ApiService } from "src/app/core/services/api.service";
import { InputModalComponent, ModalService } from "src/app/core/services/modal.service";
import { MemberSelectorModalComponent } from "src/app/features/events/components/member-selector-modal/member-selector-modal.component";
import { AvatarComponent } from "src/app/shared/components/avatar/avatar.component";
import { ModalLayoutComponent } from "src/app/shared/components/modal-layout/modal-layout.component";
import { GroupPipe } from "src/app/shared/pipes/group.pipe";
import { MemberProfilePhotoUrlPipe } from "src/app/shared/pipes/member-profile-photo-url.pipe";
import { getYoutubeThumbnailUrl, parseYoutubeVideoId } from "src/helpers/youtube";
import { SDK } from "src/sdk";
import { MemberNamePipe } from "src/app/shared/pipes/member-name.pipe";

@Component({
	selector: "bo-album-video-modal",
	templateUrl: "./album-video-modal.component.html",
	styleUrl: "./album-video-modal.component.scss",
	imports: [MemberNamePipe, IonIcon, ModalLayoutComponent, AvatarComponent, MemberProfilePhotoUrlPipe, GroupPipe],
})
export class AlbumVideoModalComponent extends InputModalComponent<SDK.AlbumVideoResponseWithLinks> implements OnInit {
	album!: SDK.AlbumResponseWithLinks;
	video?: SDK.AlbumVideoResponseWithLinks;

	url = signal("");
	caption = signal("");
	members = signal<SDK.MemberResponse[]>([]);

	saving = signal(false);
	error = signal<string | null>(null);

	youtubeId = computed(() => parseYoutubeVideoId(this.url()));
	thumbnailUrl = computed(() => {
		const youtubeId = this.youtubeId();
		return youtubeId ? getYoutubeThumbnailUrl(youtubeId) : null;
	});
	urlInvalid = computed(() => !!this.url().trim() && !this.youtubeId());

	constructor(
		modalController: ModalController,
		private api: ApiService,
		private modalService: ModalService,
	) {
		super(modalController);
		addIcons({ addOutline, closeOutline, logoYoutube });
	}

	ngOnInit(): void {
		if (!this.video) return;
		this.url.set(this.video.url);
		this.caption.set(this.video.caption ?? "");
		this.members.set(this.video.members);
	}

	async selectMembers() {
		const selectedIds = computed(() => this.members().map((member) => member.id));

		await this.modalService.componentModal(
			MemberSelectorModalComponent,
			{
				keepOpenAfterSelect: true,
				title: "Kdo je ve videu",
				subtitle: "Vyber lidi, které je ve videu vidět.",
				selectedIds,
				onSelect: (member: SDK.MemberResponse) => this.members.update((members) => [...members, member]),
				onDeselect: (member: SDK.MemberResponse) => this.removeMember(member),
				onClearAll: () => this.members.set([]),
			},
			{ cssClass: "dialog-picker" },
		);
	}

	removeMember(member: SDK.MemberResponse) {
		this.members.update((members) => members.filter((item) => item.id !== member.id));
	}

	async save() {
		const url = this.url().trim();
		if (!url) return this.error.set("Vlož odkaz na video.");
		if (!this.youtubeId()) return this.error.set("Odkaz nevede na video na YouTube.");

		this.error.set(null);
		this.saving.set(true);

		const body = {
			url,
			caption: this.caption().trim() || null,
			memberIds: this.members().map((member) => member.id),
		};

		try {
			const video = this.video
				? await this.api.PhotoGalleryApi.updateAlbumVideo(this.album.id, this.video.id, body)
				: await this.api.PhotoGalleryApi.createAlbumVideo(this.album.id, body);
			this.submit.emit(video.data);
		} catch (err: any) {
			this.error.set(err?.response?.data?.message ?? "Video se nepodařilo uložit.");
		} finally {
			this.saving.set(false);
		}
	}
}
