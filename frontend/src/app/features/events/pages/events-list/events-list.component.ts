import { CommonModule } from "@angular/common";
import {
	afterNextRender,
	Component,
	computed,
	ElementRef,
	inject,
	Injector,
	OnInit,
	signal,
	viewChild,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, Params, Router } from "@angular/router";
import {
	InfiniteScrollCustomEvent,
	IonInfiniteScroll,
	IonInfiniteScrollContent,
	IonItemDivider,
	IonList,
} from "@ionic/angular/standalone";
import { UntilDestroy, untilDestroyed } from "@ngneat/until-destroy";
import { addIcons } from "ionicons";
import {
	addOutline,
	arrowBackOutline,
	arrowForwardOutline,
	arrowUndoOutline,
	closeOutline,
	downloadOutline,
	eyeOffOutline,
	eyeOutline,
	handLeftOutline,
	trashOutline,
} from "ionicons/icons";
import { DateTime } from "luxon";
import { EventStatus, EventStatusID, EventStatuses } from "src/app/core/config/event-statuses";
import { ApiService } from "src/app/core/services/api.service";
import { ModalService } from "src/app/core/services/modal.service";
import { PlatformService } from "src/app/core/services/platform.service";
import { ToastService } from "src/app/core/services/toast.service";
import { ProgramExportModalComponent } from "src/app/features/events/components/program-export-modal/program-export-modal.component";
import { Action } from "src/app/shared/components/action-buttons/action-buttons.component";
import { AdminTableCellDirective } from "src/app/shared/components/admin-table/admin-table-cell.directive";
import { AdminTableColumnComponent } from "src/app/shared/components/admin-table/admin-table-column.component";
import { AdminTableComponent, AdminTableSort } from "src/app/shared/components/admin-table/admin-table.component";
import { EventLeadersInlineComponent } from "src/app/shared/components/event-leaders-inline/event-leaders-inline.component";
import { EventHoverPreviewComponent } from "src/app/shared/components/event-hover-preview/event-hover-preview.component";
import { EventStatusBadgeComponent } from "src/app/shared/components/event-status-badge/event-status-badge.component";
import { FilterPillComponent, FilterPillOption } from "src/app/shared/components/filter-pill/filter-pill.component";
import { SortOption, SortSelectComponent } from "src/app/shared/components/sort-select/sort-select.component";
import { FilterComponent } from "src/app/shared/components/filter/filter.component";
import { FilterModel, FilterValues } from "src/app/shared/components/filter/filter-model";
import { PageContentComponent } from "src/app/shared/components/page-content/page-content.component";
import { PageHeaderComponent } from "src/app/shared/components/page-header/page-header.component";
import { PageFooterComponent } from "src/app/shared/components/page-footer/page-footer.component";
import { EventsViewSwitchComponent } from "src/app/features/events/components/events-view-switch/events-view-switch.component";
import { ExtractExisting, UrlParams } from "src/helpers/typings";
import { SDK } from "src/sdk";
import { EventCreateModalComponent } from "../../components/event-create-modal/event-create-modal.component";
import { getPagesToLoad, getParamsKey, ListLoadMode } from "src/helpers/list-loading";

type EventStatusActions = ExtractExisting<
	keyof SDK.EventResponseWithLinks["_links"],
	"publishEvent" | "unpublishEvent" | "uncancelEvent" | "cancelEvent" | "rejectEvent" | "submitEvent"
>;

@UntilDestroy()
@Component({
	selector: "bo-events-list",
	templateUrl: "./events-list.component.html",
	styleUrls: ["./events-list.component.scss"],

	imports: [
		CommonModule,
		FormsModule,
		IonInfiniteScroll,
		IonInfiniteScrollContent,
		IonItemDivider,
		IonList,
		EventStatusBadgeComponent,
		EventLeadersInlineComponent,
		EventHoverPreviewComponent,
		AdminTableComponent,
		AdminTableColumnComponent,
		AdminTableCellDirective,
		PageContentComponent,
		PageHeaderComponent,
		PageFooterComponent,
		EventsViewSwitchComponent,
		FilterComponent,
		FilterPillComponent,
		SortSelectComponent,
	],
	providers: [FilterModel],
})
export class EventsListComponent implements OnInit {
	private model = inject(FilterModel);

	events = signal<SDK.EventResponseWithLinks[]>([]);
	years = signal<number[]>([]);
	currentYearString = String(new Date().getFullYear());

	readonly futureFilterValue = "budouci";

	selectedYears = computed(() => this.normalizeFilterValueToArray(this.model.value("year")));
	selectedStatuses = computed(() => this.normalizeFilterValueToArray(this.model.value("status")));
	selectedLeaderFilters = computed(() => this.normalizeFilterValueToArray(this.model.value("leaders")));

	private readonly defaultSortColumn = "dateFrom";
	private readonly defaultSortOrder = "ASC";

	sortColumn = computed<string | null>(() => (this.model.value("sort") as string) ?? this.defaultSortColumn);
	sortOrder = computed<string>(() => (this.model.value("order") as string) || this.defaultSortOrder);

	readonly sortOptions: SortOption[] = [
		{ key: "name", label: "Název" },
		{ key: "dateFrom", label: "Datum" },
		{ key: "status", label: "Stav" },
	];

	statuses = signal<Record<string, EventStatus>>({});

	isDesktop = signal(true);

	yearOptions = computed<FilterPillOption[]>(() => [
		{ value: this.futureFilterValue, label: "Budoucí" },
		...this.years().map((year) => ({ value: String(year), label: String(year) })),
	]);
	statusOptions = computed<FilterPillOption[]>(() =>
		Object.entries(this.statuses()).map(([key, status]) => ({
			value: key,
			label: status.name,
			background: status.background,
			foreground: status.foreground,
		})),
	);
	readonly leaderOptions: FilterPillOption[] = [
		{ value: "my", label: "Moje akce" },
		{ value: "noleader", label: "Akce bez vedoucího" },
	];

	actions = signal<Action[]>([
		{
			text: "Nová akce",
			icon: "add-outline",
			pinned: true,
			handler: () => this.create(),
		},
		{
			text: "Stáhnout program",
			icon: "download-outline",
			handler: () => this.exportProgram(),
		},
		{
			text: "Smazané akce",
			icon: "trash-outline",
			handler: () => this.router.navigate(["smazane"], { relativeTo: this.route }),
		},
	]);

	page = 1;
	private pastPage = 0;
	readonly pageSize = 50;
	private loadToken = 0;
	private hasMoreFuture = false;
	private pastEvents: SDK.EventResponseWithLinks[] = [];
	private futureEvents: SDK.EventResponseWithLinks[] = [];

	aroundToday = signal(false);
	hasMorePast = signal(false);
	pastScrollReady = signal(false);
	private loadedFilterKey: string | null = null;

	private hasLeft = false;

	filter: UrlParams = {};

	rowLink = (event: SDK.EventResponseWithLinks) => "" + event.id;
	rowId = (event: SDK.EventResponseWithLinks) => "event-" + event.id;

	private hoverPreview = viewChild(EventHoverPreviewComponent);
	private pageContent = viewChild(PageContentComponent);
	private rowsWrapper = viewChild<ElementRef<HTMLElement>>("rowsWrapper");
	private injector = inject(Injector);

	constructor(
		private api: ApiService,
		private router: Router,
		private route: ActivatedRoute,
		private modalService: ModalService,
		private toasts: ToastService,
		private platformService: PlatformService,
	) {
		this.platformService.isLg.pipe(untilDestroyed(this)).subscribe((isLg) => this.isDesktop.set(isLg));

		addIcons({
			addOutline,
			handLeftOutline,
			arrowForwardOutline,
			eyeOutline,
			arrowBackOutline,
			eyeOffOutline,
			closeOutline,
			downloadOutline,
			arrowUndoOutline,
			trashOutline,
		});
	}

	ionViewWillEnter(): void {
		this.hoverPreview()?.resume();
		if (this.hasLeft) this.loadEvents(this.filter, "refresh");
	}

	ionViewWillLeave(): void {
		this.hoverPreview()?.pause();
		this.hasLeft = true;
	}

	rowActionsHeader = (event: SDK.EventResponseWithLinks) => event.name;

	eventActions = (event: SDK.EventResponseWithLinks): Action[] => {
		return [
			{
				text: "Vést akci",
				color: "success",
				icon: handLeftOutline,
				hidden: !event._links.leadEvent.allowed,
				handler: () => this.leadEvent(event),
			},
			{
				text: "Ke schválení",
				icon: arrowForwardOutline,
				color: "primary",
				hidden: !event._links.submitEvent.allowed,
				handler: () => this.eventStatusAction(event, "submitEvent"),
			},
			{
				text: "Do programu",
				icon: eyeOutline,
				color: "primary",
				hidden: !event._links.publishEvent.allowed,
				handler: () => this.eventStatusAction(event, "publishEvent"),
			},
			{
				text: "Vrátit k úpravám",
				icon: arrowBackOutline,
				color: "danger",
				hidden: !event._links.rejectEvent.allowed,
				handler: () => this.eventStatusAction(event, "rejectEvent"),
			},
			{
				text: "Odebrat z programu",
				icon: eyeOffOutline,
				color: "danger",
				hidden: !event._links.unpublishEvent.allowed,
				handler: () => this.eventStatusAction(event, "unpublishEvent"),
			},
			{
				text: "Označit jako zrušenou",
				color: "danger",
				icon: closeOutline,
				hidden: !event._links.cancelEvent.allowed,
				handler: () => this.eventStatusAction(event, "cancelEvent"),
			},
			{
				text: "Odzrušit",
				icon: arrowUndoOutline,
				hidden: !event._links.uncancelEvent.allowed,
				handler: () => this.eventStatusAction(event, "uncancelEvent"),
			},
			{
				text: "Smazat",
				role: "destructive",
				color: "danger",
				icon: trashOutline,
				hidden: !event._links.deleteEvent.allowed,
				handler: () => this.deleteEvent(event),
			},
			{
				text: "Obnovit",
				role: "destructive",
				color: "success",
				icon: arrowUndoOutline,
				hidden: !event._links.restoreEvent.allowed,
				handler: () => this.restoreEvent(event),
			},
		];
	};

	private async leadEvent(event: SDK.EventResponseWithLinks) {
		await this.api.EventsApi.leadEvent(event.id);
		this.toasts.toast("Uloženo");
		this.loadEvents(this.filter, "refresh");
	}

	private async eventStatusAction(event: SDK.EventResponseWithLinks, action: EventStatusActions) {
		if (!event._links[action].allowed) {
			this.toasts.toast("K této akci nemáš oprávnění.");
			return;
		}

		const statusNote = await this.modalService.statusNoteModal("Poznámka ke změně stavu");
		if (statusNote === null) return;

		await this.api.EventsApi[action](event.id, { statusNote });
		this.toasts.toast("Uloženo");
		this.loadEvents(this.filter, "refresh");
	}

	private async deleteEvent(event: SDK.EventResponseWithLinks) {
		const confirmation = await this.modalService.deleteConfirmationModal(
			`Opravdu chcete smazat akci ${event.name}?`,
		);
		if (!confirmation) return;

		await this.api.EventsApi.deleteEvent(event.id);
		this.toasts.toast("Akce smazána");
		this.loadEvents(this.filter, "refresh");
	}

	private async restoreEvent(event: SDK.EventResponseWithLinks) {
		await this.api.EventsApi.restoreEvent(event.id);
		this.toasts.toast("Akce obnovena");
		this.loadEvents(this.filter, "refresh");
	}

	async create() {
		const eventData = await this.modalService.componentModal(
			EventCreateModalComponent,
			{},
			{ cssClass: "dialog-brand" },
		);
		if (!eventData) return;

		const event = await this.api.EventsApi.createEvent(eventData).then((res) => res.data);
		this.toasts.toast("Akce vytvořena.");

		this.router.navigate([event.id], { relativeTo: this.route });
	}

	async exportProgram() {
		const format = await this.modalService.componentModal(
			ProgramExportModalComponent,
			{},
			{ cssClass: "dialog-brand" },
		);
		if (!format) return;

		const params = this.listParams(this.filter);

		this.toasts.toast("Připravuji program…");
		const res = await this.api.EventsApi.exportEventsProgram({ ...params, format }, { responseType: "blob" });

		const url = URL.createObjectURL(res.data as unknown as Blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = `program.${format}`;
		a.click();
		URL.revokeObjectURL(url);
	}

	ngOnInit(): void {
		this.loadYears();
		this.loadStatuses();

		this.route.queryParams.pipe(untilDestroyed(this)).subscribe((params) => this.onParams(params));
		this.model.apply$.pipe(untilDestroyed(this)).subscribe((filter) => this.applyFilter(filter));
	}

	onParams(params: Params) {
		this.model.setCommitted(this.modelFromParams(params));

		const filterKey = getParamsKey(params);
		if (filterKey === this.loadedFilterKey) return;
		this.loadedFilterKey = filterKey;

		this.filter = { ...params };
		this.loadEvents(this.filter);
	}

	private modelFromParams(p: Params): FilterValues {
		return {
			year: this.normalizeFilterValueToArray(p["year"]),
			status: this.normalizeFilterValueToArray(p["status"]),
			leaders: this.normalizeFilterValueToArray(p["leaders"]),
			sort: p["sort"] ?? null,
			order: p["order"] ?? null,
		};
	}

	private applyFilter(filter: FilterValues) {
		const list = (value: unknown) => {
			const array = this.normalizeFilterValueToArray(value);
			return array.length ? array.join(",") : null;
		};
		this.router.navigate([], {
			queryParams: {
				year: list(filter["year"]),
				status: list(filter["status"]),
				leaders: list(filter["leaders"]),
				sort: (filter["sort"] as string) || null,
				order: (filter["order"] as string) || null,
			},
			queryParamsHandling: "merge",
			replaceUrl: true,
		});
	}

	onSortChange(sort: AdminTableSort) {
		this.model.patch({ sort: sort.sort || null, order: sort.sort ? sort.order : null });
	}

	setFilterParam(name: string, value: string | string[] | null) {
		this.model.set(name, value);
	}

	setDateFilter(values: string[]) {
		const wasFuture = this.selectedYears().includes(this.futureFilterValue);
		const isFuture = values.includes(this.futureFilterValue);

		if (isFuture && !wasFuture) {
			this.setFilterParam("year", [this.futureFilterValue]);
		} else if (isFuture && values.length > 1) {
			this.setFilterParam(
				"year",
				values.filter((value) => value !== this.futureFilterValue),
			);
		} else {
			this.setFilterParam("year", values);
		}
	}

	toggleCurrentYear() {
		const selectedYears = this.selectedYears();
		const hasCurrentYear = selectedYears.includes(this.currentYearString);

		this.setFilterParam(
			"year",
			hasCurrentYear
				? selectedYears.filter((year) => year !== this.currentYearString)
				: [...selectedYears, this.currentYearString],
		);
	}

	getLeadersString(event: SDK.EventResponseWithLinks) {
		return event.leaders?.map((item) => item.nickname).join(", ");
	}

	private async loadYears() {
		const years = await this.api.EventsApi.getEventsYears().then((res) => res.data);
		years.sort((a, b) => b - a);

		this.years.set(years);
	}

	private async loadStatuses() {
		const statuses = await this.api.EventsApi.getEventsStatuses().then((res) => res.data);
		const statusMap = Object.fromEntries(
			statuses.map((status) => [
				status,
				EventStatuses[status as EventStatusID] || {
					name: status,
					color: "#ccc",
					background: "var(--bo-neutral-pill, #eef1f6)",
					foreground: "var(--bo-neutral-pill-text, #6b7185)",
				},
			]),
		);

		this.statuses.set(statusMap);
	}

	async onInfiniteScroll(e: InfiniteScrollCustomEvent) {
		await this.loadEvents(this.filter, "more");
		e.target.complete();
	}

	async onInfiniteScrollTop(e: InfiniteScrollCustomEvent) {
		if (this.pastScrollReady()) await this.loadPastEvents();
		e.target.complete();
	}

	private async loadEvents(filter: UrlParams, mode: ListLoadMode = "reset") {
		if (mode === "more") {
			if (!this.hasMoreFuture) return;
			this.page++;
		} else if (mode === "reset") {
			this.page = 1;
			this.pastPage = 0;
			this.pastEvents = [];
			this.futureEvents = [];
			this.hasMorePast.set(false);
			this.pastScrollReady.set(false);
			this.events.set([]);
		}

		const params: SDK.EventsApiListEventsQueryParams = { ...this.listParams(filter), limit: this.pageSize };
		const aroundToday = this.isAroundToday(params);
		const today = this.today();

		const token = mode === "more" ? this.loadToken : ++this.loadToken;

		const futureParams = aroundToday ? { ...params, dateFrom: today } : params;
		const pastPages = aroundToday && mode !== "more" ? Math.max(this.pastPage, 1) : 0;

		const result = await Promise.all([
			this.fetchPages(futureParams, getPagesToLoad(mode, this.page)),
			this.fetchPages(this.pastParams(params), getPagesToLoad("refresh", pastPages)),
		]).catch((err) => {
			if (mode === "refresh") return null;
			throw err;
		});

		if (token !== this.loadToken || !result) return;

		const [futurePages, pastPagesData] = result;

		this.hasMoreFuture = this.isFullPage(futurePages);
		const future = futurePages.flat().filter((event) => !aroundToday || event.dateFrom.slice(0, 10) >= today);
		this.futureEvents = mode === "more" ? [...this.futureEvents, ...future] : future;

		if (mode !== "more") {
			this.aroundToday.set(aroundToday);
			this.pastPage = pastPages;
			this.hasMorePast.set(this.isFullPage(pastPagesData));
			this.pastEvents = pastPagesData.flat().reverse();
		}

		this.events.set([...this.pastEvents, ...this.futureEvents]);

		if (mode === "reset" && aroundToday) {
			await this.waitForRender();
			await this.scrollToUpcoming(today);
		}
	}

	private async loadPastEvents() {
		if (!this.aroundToday() || !this.hasMorePast()) return;

		const token = this.loadToken;
		const page = this.pastPage + 1;
		const params = this.pastParams({ ...this.listParams(this.filter), limit: this.pageSize });

		const [events] = await this.fetchPages(params, [page]);
		if (token !== this.loadToken) return;

		this.pastPage = page;
		this.hasMorePast.set(events.length >= this.pageSize);

		const anchor = this.getScrollAnchor();

		this.pastEvents = [...[...events].reverse(), ...this.pastEvents];
		this.events.set([...this.pastEvents, ...this.futureEvents]);

		await this.waitForRender();
		await this.restoreScrollAnchor(anchor);
	}

	private async waitForRender() {
		await new Promise<void>((resolve) => afterNextRender(() => resolve(), { injector: this.injector }));

		const elements = this.rowsWrapper()?.nativeElement.querySelectorAll("ion-item, ion-label") ?? [];
		await Promise.all([...elements].map((element) => (element as HTMLIonItemElement).componentOnReady?.()));
		await new Promise((resolve) => requestAnimationFrame(resolve));
	}

	private fetchPages(params: SDK.EventsApiListEventsQueryParams, pages: number[]) {
		return Promise.all(
			pages.map((page) =>
				this.api.EventsApi.listEvents({ ...params, offset: (page - 1) * this.pageSize }).then(
					(res: any) => res.data as SDK.EventResponseWithLinks[],
				),
			),
		);
	}

	private isFullPage(pages: SDK.EventResponseWithLinks[][]) {
		const lastPage = pages[pages.length - 1];
		return !!lastPage && lastPage.length >= this.pageSize;
	}

	private isAroundToday(params: SDK.EventsApiListEventsQueryParams) {
		return !params.year?.length && !params.dateFrom && params.sort === "dateFrom" && params.order === "ASC";
	}

	private pastParams(params: SDK.EventsApiListEventsQueryParams): SDK.EventsApiListEventsQueryParams {
		const yesterday = DateTime.now().startOf("day").minus({ days: 1 }).toISODate() ?? undefined;
		return { ...params, dateTill: yesterday, order: "DESC" };
	}

	private today() {
		return DateTime.now().startOf("day").toISODate()!;
	}

	private getRowElement(event: SDK.EventResponseWithLinks) {
		return document.getElementById(this.rowId(event));
	}

	private getScrollAnchor() {
		const event = this.events()[0];
		const element = event ? this.getRowElement(event) : null;
		return element ? { event, top: element.getBoundingClientRect().top } : null;
	}

	private async restoreScrollAnchor(anchor: { event: SDK.EventResponseWithLinks; top: number } | null) {
		const element = anchor ? this.getRowElement(anchor.event) : null;
		const scrollElement = await this.pageContent()?.contentEl?.getScrollElement();
		if (!anchor || !element || !scrollElement) return;

		scrollElement.scrollTop += element.getBoundingClientRect().top - anchor.top;
	}

	private async scrollToUpcoming(today: string) {
		const upcoming = this.events().find((event) => event.dateTill.slice(0, 10) >= today);
		const element = upcoming ? this.getRowElement(upcoming) : null;
		const scrollElement = await this.pageContent()?.contentEl?.getScrollElement();

		if (scrollElement) {
			scrollElement.scrollTop = element
				? scrollElement.scrollTop +
					element.getBoundingClientRect().top -
					scrollElement.getBoundingClientRect().top
				: scrollElement.scrollHeight;
		}

		this.pastScrollReady.set(true);
	}

	private listParams(filter: UrlParams): SDK.EventsApiListEventsQueryParams {
		const leaders = this.normalizeFilterValueToArray((filter as any)["leaders"]);

		const dateFilters = this.normalizeFilterValueToArray((filter as any)["year"]);
		const showFuture = dateFilters.includes(this.futureFilterValue);
		const years = dateFilters.filter((value) => value !== this.futureFilterValue).map((year) => parseInt(year, 10));

		return {
			search: filter.search || undefined,
			status: this.normalizeFilterValueToArray((filter as any)["status"]),
			year: years,
			dateFrom: showFuture ? (DateTime.now().startOf("day").toISODate() ?? undefined) : undefined,
			my: leaders.includes("my"),
			noleader: leaders.includes("noleader"),
			deleted: !!filter.deleted,
			sort: (filter as any)["sort"] || this.defaultSortColumn,
			order: (filter as any)["order"] || this.defaultSortOrder,
		};
	}

	private normalizeFilterValueToArray(value: unknown): string[] {
		if (Array.isArray(value)) return value.filter((item) => !!item).map((item) => String(item));
		if (!value) return [];

		return String(value)
			.split(",")
			.map((item) => item.trim())
			.filter((item) => !!item);
	}
}
