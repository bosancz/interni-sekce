import { CommonModule } from "@angular/common";
import { Component, OnInit, signal } from "@angular/core";
import { FormControl, FormGroup, ReactiveFormsModule } from "@angular/forms";
import { ModalController } from "@ionic/angular/standalone";
import { UntilDestroy, untilDestroyed } from "@ngneat/until-destroy";
import { firstValueFrom } from "rxjs";
import { GroupsService } from "src/app/core/services/groups.service";
import { InputModalComponent } from "src/app/core/services/modal.service";
import { GroupsSelectComponent } from "src/app/shared/components/groups-select/groups-select.component";
import { ModalLayoutComponent } from "src/app/shared/components/modal-layout/modal-layout.component";
import { SwitchComponent } from "src/app/shared/components/switch/switch.component";
import { SDK } from "src/sdk";

@UntilDestroy()
@Component({
	selector: "bo-event-create-modal",
	templateUrl: "./event-create-modal.component.html",
	styleUrls: ["./event-create-modal.component.scss"],

	imports: [CommonModule, ReactiveFormsModule, ModalLayoutComponent, GroupsSelectComponent, SwitchComponent],
})
export class EventCreateModalComponent extends InputModalComponent<SDK.EventCreateBody> implements OnInit {
	data: Partial<SDK.EventCreateBody> = {};

	showValidationErrors = false;

	leadersEvent = signal(false);

	constructor(
		modalController: ModalController,
		private groupsService: GroupsService,
	) {
		super(modalController);
	}

	form = new FormGroup({
		name: new FormControl<string>("", { nonNullable: true }),
		dateFrom: new FormControl<string>("", { nonNullable: true }),
		dateTill: new FormControl<string>("", { nonNullable: true }),
		groupsIds: new FormControl<number[]>([], { nonNullable: true }),
	});

	ngOnInit() {
		this.selectChildrenGroups();

		this.form.patchValue({
			dateFrom: this.data.dateFrom,
			dateTill: this.data.dateTill,
			name: this.data.name,
		});

		this.form.controls.dateFrom.valueChanges.pipe(untilDestroyed(this)).subscribe((dateFrom) => {
			const dateTill = this.form.controls.dateTill.value;
			if (/^\d{4}-\d{2}-\d{2}$/.test(dateFrom) && dateFrom >= "1900" && (!dateTill || dateTill < dateFrom))
				this.form.controls.dateTill.setValue(dateFrom);
		});
	}

	setLeadersEvent(leadersEvent: boolean) {
		this.leadersEvent.set(leadersEvent);
		if (leadersEvent) this.form.controls.groupsIds.disable();
		else this.form.controls.groupsIds.enable();
	}

	private async selectChildrenGroups() {
		const groups = await firstValueFrom(this.groupsService.groups);
		if (this.form.controls.groupsIds.dirty) return;
		this.form.controls.groupsIds.setValue(
			groups.filter((group) => group.active && group.children).map((group) => group.id),
		);
	}

	async createEvent() {
		this.form.markAllAsTouched();

		this.showValidationErrors = true;
		if (!this.form.valid) return;

		// TODO: create a typed form
		let eventData = this.form.getRawValue();

		if (eventData.dateFrom && eventData.dateTill) {
			const dates = [eventData.dateFrom, eventData.dateTill];
			dates.sort();
			eventData.dateFrom = dates[0];
			eventData.dateTill = dates[1];
		}

		const leadersEvent = this.leadersEvent();

		this.submit.emit({
			...eventData,
			groupsIds: leadersEvent ? [] : eventData.groupsIds,
			leadersEvent,
			description: null,
			type: null,
		});
	}
}
