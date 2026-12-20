import { DatePipe, JsonPipe } from "@angular/common";
import { Component, computed, OnInit, signal } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { ActivatedRoute, Params, Router, RouterLink } from "@angular/router";
import {
	InfiniteScrollCustomEvent,
	IonButton,
	IonIcon,
	IonInfiniteScroll,
	IonInfiniteScrollContent,
	IonSkeletonText,
	ViewWillEnter,
} from "@ionic/angular/standalone";
import { UntilDestroy, untilDestroyed } from "@ngneat/until-destroy";
import { addIcons } from "ionicons";
import { chevronDownOutline, chevronUpOutline, openOutline, refreshOutline } from "ionicons/icons";
import {
	AuditLogArea,
	AuditLogAreas,
	AuditLogOperation,
	AuditLogOperations,
	AuditLogTarget,
} from "src/app/core/config/audit-log-operations";
import { ApiService } from "src/app/core/services/api.service";
import { ToastService } from "src/app/core/services/toast.service";
import { FilterPillComponent, FilterPillOption } from "src/app/shared/components/filter-pill/filter-pill.component";
import { PageContentComponent } from "src/app/shared/components/page-content/page-content.component";
import { PageHeaderComponent } from "src/app/shared/components/page-header/page-header.component";
import { TooltipDirective } from "src/app/shared/directives/tooltip.directive";
import { SDK } from "src/sdk";

const PAGE_SIZE = 50;

const SUMMARY_KEYS = ["login", "nickname", "name", "title", "email"];

const TARGET_LABELS: Record<AuditLogTarget, string> = {
	event: "akce",
	member: "člen",
	album: "album",
	user: "uživatel",
	photoCategory: "kategorie",
};

const TARGET_URLS: Record<AuditLogTarget, string> = {
	event: "/akce",
	member: "/databaze/clenove",
	album: "/galerie/alba",
	user: "/admin/uzivatele",
	photoCategory: "/admin/fotky/kategorie",
};

interface AuditLogDay {
	date: string;
	entries: SDK.AuditLogEntryResponse[];
}

@UntilDestroy()
@Component({
	selector: "bo-audit-log",
	templateUrl: "./audit-log.component.html",
	styleUrl: "./audit-log.component.scss",
	imports: [
		PageHeaderComponent,
		PageContentComponent,
		FilterPillComponent,
		IonButton,
		IonIcon,
		IonSkeletonText,
		IonInfiniteScroll,
		IonInfiniteScrollContent,
		RouterLink,
		DatePipe,
		JsonPipe,
		TooltipDirective,
	],
})
export class AuditLogComponent implements OnInit, ViewWillEnter {
	entries = signal<SDK.AuditLogEntryResponse[] | undefined>(undefined);
	hasMore = signal(false);
	expanded = signal<Set<number>>(new Set());
	users = signal<SDK.UserResponseWithLinks[]>([]);

	params = toSignal(this.route.queryParams, { initialValue: {} as Params });

	selectedAreas = computed(() => this.toArray(this.params()["oblast"]));
	selectedUser = computed(() => this.toArray(this.params()["uzivatel"]));
	selectedResult = computed(() => (this.params()["chyby"] === "1" ? ["errors"] : []));

	days = computed<AuditLogDay[]>(() => {
		const days: AuditLogDay[] = [];
		for (const entry of this.entries() ?? []) {
			const date = new Date(entry.createdAt).toDateString();
			const day = days[days.length - 1];
			if (day?.date === date) day.entries.push(entry);
			else days.push({ date, entries: [entry] });
		}
		return days;
	});

	readonly areaOptions: FilterPillOption[] = Object.entries(AuditLogAreas).map(([value, label]) => ({
		value,
		label,
	}));

	readonly resultOptions: FilterPillOption[] = [{ value: "errors", label: "Jen chyby" }];

	userOptions = computed<FilterPillOption[]>(() =>
		this.users().map((user) => ({ value: String(user.id), label: this.userName(user) })),
	);

	private request = 0;
	private loadedKey: string | null = null;
	private entered = false;

	constructor(
		private api: ApiService,
		private route: ActivatedRoute,
		private router: Router,
		private toastService: ToastService,
	) {
		addIcons({ chevronDownOutline, chevronUpOutline, openOutline, refreshOutline });
	}

	ngOnInit() {
		this.route.queryParams.pipe(untilDestroyed(this)).subscribe((params) => {
			const key = JSON.stringify(params);
			if (key === this.loadedKey) return;
			this.loadedKey = key;
			this.load();
		});
		this.loadUsers();
	}

	ionViewWillEnter() {
		if (this.entered) this.load();
		this.entered = true;
	}

	async load(more = false) {
		const offset = more ? (this.entries()?.length ?? 0) : 0;
		const request = ++this.request;
		if (!more) this.entries.set(undefined);

		const areas = this.selectedAreas() as AuditLogArea[];
		const userId = Number(this.selectedUser()[0]) || undefined;

		try {
			const entries = await this.api.AuditLogApi.listAuditLog({
				userId,
				operations: areas.length ? this.operationsOf(areas) : undefined,
				errors: this.selectedResult().length ? true : undefined,
				limit: PAGE_SIZE,
				offset,
			}).then((res) => res.data);
			if (request !== this.request) return;
			this.entries.set(more ? [...(this.entries() ?? []), ...entries] : entries);
			this.hasMore.set(entries.length === PAGE_SIZE);
		} catch {
			this.toastService.toast("Nepodařilo se načíst log akcí.", { color: "warning" });
			if (!more) this.entries.set([]);
		}
	}

	async onInfiniteScroll(e: InfiniteScrollCustomEvent) {
		try {
			await this.load(true);
		} finally {
			e.target.complete();
		}
	}

	setFilter(name: "oblast" | "uzivatel" | "chyby", values: string[]) {
		const value = name === "chyby" ? (values.length ? "1" : null) : values.length ? values.join(",") : null;
		this.router.navigate([], { queryParams: { [name]: value }, queryParamsHandling: "merge", replaceUrl: true });
	}

	filterUser(userId: number | null | undefined) {
		if (userId) this.setFilter("uzivatel", [String(userId)]);
	}

	toggle(entry: SDK.AuditLogEntryResponse) {
		const expanded = new Set(this.expanded());
		if (expanded.has(entry.id)) expanded.delete(entry.id);
		else expanded.add(entry.id);
		this.expanded.set(expanded);
	}

	operation(entry: SDK.AuditLogEntryResponse): AuditLogOperation | undefined {
		return AuditLogOperations[entry.operation];
	}

	label(entry: SDK.AuditLogEntryResponse) {
		return this.operation(entry)?.label ?? `${entry.method} ${entry.path}`;
	}

	target(entry: SDK.AuditLogEntryResponse) {
		const operation = this.operation(entry);
		if (!operation?.target) return null;
		const id = (operation.param && entry.params?.[operation.param]) || entry.resultId;
		if (!id) return null;
		return { label: `${TARGET_LABELS[operation.target]} ${id}`, url: [TARGET_URLS[operation.target], id] };
	}

	summary(entry: SDK.AuditLogEntryResponse) {
		const body = entry.body as Record<string, unknown> | null | undefined;
		if (!body) return null;
		for (const key of SUMMARY_KEYS) {
			const value = body[key];
			if (typeof value === "string" && value) return value;
		}
		return null;
	}

	userName(user: SDK.UserResponse) {
		return user.member?.nickname || user.login;
	}

	isError(entry: SDK.AuditLogEntryResponse) {
		return entry.statusCode >= 400;
	}

	private async loadUsers() {
		try {
			const users = await this.api.UsersApi.listUsers({ sort: "login", limit: 1000 }).then((res) => res.data);
			this.users.set(users);
		} catch {
			this.users.set([]);
		}
	}

	private operationsOf(areas: AuditLogArea[]) {
		return Object.entries(AuditLogOperations)
			.filter(([, operation]) => areas.includes(operation.area))
			.map(([name]) => name);
	}

	private toArray(value: unknown): string[] {
		if (Array.isArray(value)) return value.map(String).filter(Boolean);
		if (!value) return [];
		return String(value)
			.split(",")
			.map((item) => item.trim())
			.filter(Boolean);
	}
}
