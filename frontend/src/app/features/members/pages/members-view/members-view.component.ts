import { Component, computed, DestroyRef, effect, ElementRef, signal, viewChild } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { ActivatedRoute, Router } from "@angular/router";
import { ViewWillEnter, ViewWillLeave } from "@ionic/angular/standalone";
import { addIcons } from "ionicons";
import {
	calendarOutline,
	callOutline,
	gitMergeOutline,
	imagesOutline,
	medkitOutline,
	personCircleOutline,
} from "ionicons/icons";
import { map } from "rxjs/operators";
import { apiResource } from "src/app/core/helpers/api-resource";
import { ApiService } from "src/app/core/services/api.service";
import { ModalService } from "src/app/core/services/modal.service";
import { TitleService } from "src/app/core/services/title.service";
import { ToastService } from "src/app/core/services/toast.service";
import { Action } from "src/app/shared/components/action-buttons/action-buttons.component";
import { GroupBadgeComponent } from "src/app/shared/components/group-badge/group-badge.component";
import { PageContentComponent } from "src/app/shared/components/page-content/page-content.component";
import { PageFooterComponent } from "src/app/shared/components/page-footer/page-footer.component";
import { PageHeaderComponent } from "src/app/shared/components/page-header/page-header.component";
import { TabComponent } from "src/app/shared/components/tab/tab.component";
import { TabsComponent } from "src/app/shared/components/tabs/tabs.component";
import { VerticalMenuItemComponent } from "src/app/shared/components/vertical-menu-item/vertical-menu-item.component";
import { VerticalMenuComponent } from "src/app/shared/components/vertical-menu/vertical-menu.component";
import { SDK } from "src/sdk";
import { MemberSelectorModalComponent } from "../../../events/components/member-selector-modal/member-selector-modal.component";
import { MemberContactComponent } from "../../components/member-contact/member-contact.component";
import MemberContactsComponent from "../../components/member-contacts/member-contacts.component";
import { MemberHealthComponent } from "../../components/member-health/member-health.component";
import { MemberInfoComponent } from "../../components/member-info/member-info.component";
import { MemberAchievementsComponent } from "../../components/member-achievements/member-achievements.component";
import { MemberTrainingsComponent } from "../../components/member-trainings/member-trainings.component";
import { MemberMergeModalComponent } from "../../components/member-merge-modal/member-merge-modal.component";
import { MemberGroupMembershipsComponent } from "../../components/member-group-memberships/member-group-memberships.component";
import { MemberMembershipComponent } from "../../components/member-membership/member-membership.component";
import { MemberPaymentComponent } from "../../components/member-payment/member-payment.component";
import { MemberEventsComponent } from "../../components/member-events/member-events.component";
import { MemberPhotosComponent } from "../../components/member-photos/member-photos.component";
import { MemberProfileComponent } from "../../components/member-profile/member-profile.component";

@Component({
	selector: "members-view",
	templateUrl: "./members-view.component.html",
	styleUrls: ["./members-view.component.scss"],
	imports: [
		TabsComponent,
		TabComponent,
		PageHeaderComponent,
		PageContentComponent,
		PageFooterComponent,
		MemberProfileComponent,
		MemberInfoComponent,
		MemberAchievementsComponent,
		MemberTrainingsComponent,
		MemberContactComponent,
		MemberMembershipComponent,
		MemberGroupMembershipsComponent,
		MemberPaymentComponent,
		MemberHealthComponent,
		MemberContactsComponent,
		GroupBadgeComponent,
		MemberPhotosComponent,
		MemberEventsComponent,
		VerticalMenuComponent,
		VerticalMenuItemComponent,
	],
})
export class MembersViewComponent implements ViewWillEnter, ViewWillLeave {
	private memberId = toSignal(this.route.params.pipe(map((params) => parseInt(params.member))));

	private memberResource = apiResource({
		params: () => this.memberId(),
		loader: ({ params, abortSignal }) =>
			this.api.MembersApi.getMember(params, { signal: abortSignal }).then((res) => res.data),
	});

	member = computed(() => (this.memberResource.hasValue() ? this.memberResource.value() : undefined));
	view = signal<"health" | "contacts" | "profile" | "events" | "photos">("profile");

	private memberEvents = viewChild(MemberEventsComponent);

	// actions that do not apply to the member are hidden,
	// actions that apply but the user is not permitted to use are shown disabled
	actions = computed<Action[]>(() => {
		const links = this.member()?._links;

		return [
			{
				text: "Sloučit s…",
				icon: "git-merge-outline",
				hidden: !links?.mergeMember.applicable,
				disabled: !links?.mergeMember.allowed,
				handler: () => this.merge(),
			},
			{
				text: "Smazat",
				role: "destructive",
				icon: "trash",
				color: "danger",
				hidden: !links?.deleteMember.applicable,
				disabled: !links?.deleteMember.allowed,
				handler: () => this.delete(),
			},
			{
				text: "Obnovit",
				role: "destructive",
				icon: "arrow-undo-outline",
				color: "success",
				hidden: !links?.restoreMember.applicable,
				disabled: !links?.restoreMember.allowed,
				handler: () => this.restore(),
			},
		];
	});

	constructor(
		private api: ApiService,
		private toastService: ToastService,
		private route: ActivatedRoute,
		private router: Router,
		private titleService: TitleService,
		private modalService: ModalService,
		private el: ElementRef<HTMLElement>,
		destroyRef: DestroyRef,
	) {
		destroyRef.onDestroy(() => this.titleService.removePageTitle(this.el.nativeElement));
		effect(() => {
			const member = this.member();
			if (member) this.titleService.setPageTitle(this.el.nativeElement, this.getTitleName(member) || null);
		});
		addIcons({ calendarOutline, personCircleOutline, medkitOutline, callOutline, imagesOutline, gitMergeOutline });
	}

	ionViewWillEnter(): void {
		this.memberEvents()?.resume();
	}

	ionViewWillLeave(): void {
		this.memberEvents()?.pause();
	}

	reloadMember() {
		this.memberResource.reload();
	}

	async updateMember(data: SDK.MemberUpdateBody) {
		if (!this.member()) return;

		const toast = await this.toastService.toast("Ukládám...");

		this.memberResource.value.set({ ...this.member()!, ...data });

		try {
			await this.api.MembersApi.updateMember(this.member()!.id, data);

			toast.dismiss();
			this.toastService.toast("Uloženo.");
		} catch (e) {
			toast.dismiss();
			this.toastService.toast("Chyba při ukládání.", { color: "danger" });
		}

		this.reloadMember();
	}

	/**
	 * The membership fee has its own admin-only route (see MemberMembershipUpdatePermission), so it
	 * is saved separately from the rest of the member's fields.
	 */
	async updateMemberMembership(data: SDK.MemberMembershipUpdateBody) {
		const member = this.member();
		if (!member) return;

		const toast = await this.toastService.toast("Ukládám...");

		try {
			await this.api.MembersApi.updateMemberMembership(member.id, data);

			toast.dismiss();
			this.toastService.toast("Uloženo.");
		} catch (e) {
			toast.dismiss();
			this.toastService.toast("Chyba při ukládání.", { color: "danger" });
		}

		this.reloadMember();
	}

	async delete() {
		if (!this.member()) return;

		const confirmed = await this.modalService.deleteConfirmationModal(
			`Opravdu chcete smazat člena „<strong>${this.getTitleName(this.member()!)}</strong>“?`,
			{ header: "Smazat člena?" },
		);
		if (confirmed) await this.deleteConfirmed();
	}

	async deleteConfirmed() {
		if (!this.member()) return;

		await this.api.MembersApi.deleteMember(this.member()!.id);

		this.toastService.toast(`Člen ${this.member()!.nickname} smazán.`);

		this.router.navigate(["../"], { relativeTo: this.route, replaceUrl: true });
	}

	async merge() {
		const member = this.member();
		if (!member) return;

		const other = await this.modalService.componentModal(
			MemberSelectorModalComponent,
			{
				title: "Sloučit s…",
				subtitle: `Vyber člena, se kterým se má ${this.getTitleName(member)} sloučit.`,
			},
			{ cssClass: "dialog-picker" },
		);
		if (!other) return;

		if (other.id === member.id) {
			this.toastService.toast("Člena nejde sloučit se sebou samým.", { color: "danger" });
			return;
		}

		const result = await this.modalService.componentModal(
			MemberMergeModalComponent,
			{ memberAId: member.id, memberBId: other.id },
			{ cssClass: "dialog-merge" },
		);
		if (!result) return;

		this.toastService.toast("Členové sloučeni.");

		if (result.targetId === member.id) this.reloadMember();
		else this.router.navigate(["../", result.targetId], { relativeTo: this.route, replaceUrl: true });
	}

	async restore() {
		const member = this.member();
		if (!member) return;

		await this.api.MembersApi.restoreMember(member.id);
		this.reloadMember();

		this.toastService.toast(`Člen ${member.nickname} obnoven.`);
	}

	getTitleName(member?: SDK.MemberResponseWithLinks | null) {
		if (!member) return "";
		return member.nickname || member.firstName || member.lastName || "";
	}

	getAge(member?: SDK.MemberResponseWithLinks) {}
}
