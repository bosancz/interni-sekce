import { DatePipe } from "@angular/common";
import { Component, OnInit, signal } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import {
	InfiniteScrollCustomEvent,
	IonButton,
	IonIcon,
	IonInfiniteScroll,
	IonInfiniteScrollContent,
	IonSkeletonText,
} from "@ionic/angular/standalone";
import { addIcons } from "ionicons";
import { logoGoogle, refreshOutline, timeOutline, warningOutline } from "ionicons/icons";
import { ApiService } from "src/app/core/services/api.service";
import { PlatformService } from "src/app/core/services/platform.service";
import { ToastService } from "src/app/core/services/toast.service";
import { AdminTableCellDirective } from "src/app/shared/components/admin-table/admin-table-cell.directive";
import { AdminTableColumnComponent } from "src/app/shared/components/admin-table/admin-table-column.component";
import { AdminTableComponent } from "src/app/shared/components/admin-table/admin-table.component";
import { CardContentComponent } from "src/app/shared/components/card-content/card-content.component";
import { CardHeaderComponent } from "src/app/shared/components/card-header/card-header.component";
import { CardTitleComponent } from "src/app/shared/components/card-title/card-title.component";
import { CardComponent } from "src/app/shared/components/card/card.component";
import { ItemComponent } from "src/app/shared/components/item/item.component";
import { PageContentComponent } from "src/app/shared/components/page-content/page-content.component";
import { PageHeaderComponent } from "src/app/shared/components/page-header/page-header.component";
import { TooltipDirective } from "src/app/shared/directives/tooltip.directive";
import { SDK } from "src/sdk";

const STATUS_LABELS: Record<SDK.BackupRunStatusesEnum, { label: string; pill: string }> = {
	running: { label: "Běží", pill: "bo-pill-yellow" },
	ok: { label: "V pořádku", pill: "bo-pill-green" },
	error: { label: "Chyba", pill: "bo-pill-red" },
};

const RUNS_PAGE_SIZE = 30;

const TYPE_LABELS: Record<SDK.BackupRunTypesEnum, string> = {
	database: "Databáze",
	files: "Soubory",
};

@Component({
	selector: "bo-backups",
	templateUrl: "./backups.component.html",
	styleUrl: "./backups.component.scss",
	imports: [
		PageHeaderComponent,
		PageContentComponent,
		IonButton,
		IonIcon,
		IonSkeletonText,
		IonInfiniteScroll,
		IonInfiniteScrollContent,
		CardComponent,
		CardHeaderComponent,
		CardTitleComponent,
		CardContentComponent,
		DatePipe,
		TooltipDirective,
		AdminTableComponent,
		AdminTableColumnComponent,
		AdminTableCellDirective,
		ItemComponent,
	],
})
export class BackupsComponent implements OnInit {
	backups = signal<SDK.BackupsSummaryResponse | undefined>(undefined);
	runs = signal<SDK.BackupRunResponse[] | undefined>(undefined);
	hasMoreRuns = signal(false);
	isDesktop = toSignal(this.platformService.isLg, { initialValue: true });

	private runsRequest = 0;

	statusLabels: Record<string, { label: string; pill: string }> = STATUS_LABELS;
	typeLabels: Record<string, string> = TYPE_LABELS;

	constructor(
		private api: ApiService,
		private toastService: ToastService,
		private platformService: PlatformService,
	) {
		addIcons({
			logoGoogle,
			refreshOutline,
			timeOutline,
			warningOutline,
		});
	}

	ngOnInit() {
		this.load();
	}

	async load() {
		await Promise.all([this.loadSummary(), this.loadRuns()]);
	}

	async loadSummary() {
		try {
			this.backups.set(await this.api.BackupsApi.getBackups().then((res) => res.data));
		} catch {
			this.toastService.toast("Nepodařilo se načíst stav záloh.", { color: "warning" });
		}
	}

	async loadRuns(more = false) {
		const offset = more ? (this.runs()?.length ?? 0) : 0;
		const request = ++this.runsRequest;

		try {
			const runs = await this.api.BackupsApi.listBackupRuns({ limit: RUNS_PAGE_SIZE, offset }).then(
				(res) => res.data,
			);
			if (request !== this.runsRequest) return;
			this.runs.set(more ? [...(this.runs() ?? []), ...runs] : runs);
			this.hasMoreRuns.set(runs.length === RUNS_PAGE_SIZE);
		} catch {
			this.toastService.toast("Nepodařilo se načíst historii záloh.", { color: "warning" });
			if (!more) this.runs.set([]);
		}
	}

	async onInfiniteScroll(e: InfiniteScrollCustomEvent) {
		try {
			await this.loadRuns(true);
		} finally {
			e.target.complete();
		}
	}

	ago(value: string | null | undefined) {
		if (!value) return "";
		const minutes = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 60_000));
		if (minutes < 60) return `před ${minutes} min`;
		const hours = Math.floor(minutes / 60);
		if (hours < 48) return `před ${hours} h`;
		return `před ${Math.floor(hours / 24)} dny`;
	}

	duration(run: SDK.BackupRunResponse) {
		if (!run.finishedAt) return null;
		const seconds = Math.max(
			0,
			Math.round((new Date(run.finishedAt).getTime() - new Date(run.startedAt).getTime()) / 1000),
		);
		if (seconds < 60) return `${seconds} s`;
		const minutes = Math.floor(seconds / 60);
		if (minutes < 60) return `${minutes} min ${seconds % 60} s`;
		return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
	}

	bytes(value: number | null | undefined) {
		if (value == null) return null;
		const units = ["B", "kB", "MB", "GB", "TB"];
		let size = value;
		let unit = 0;
		while (size >= 1024 && unit < units.length - 1) {
			size /= 1024;
			unit++;
		}
		return `${(Math.round(size * 10) / 10).toLocaleString("cs-CZ")} ${units[unit]}`;
	}

	files(count: number) {
		if (count === 1) return "1 soubor";
		if (count >= 2 && count <= 4) return `${count} soubory`;
		return `${count.toLocaleString("cs-CZ")} souborů`;
	}

	keep(value: number | null | undefined, unit: "days" | "months") {
		if (value == null) return "Nic se nemaže";
		const one = unit === "days" ? "den" : "měsíc";
		const few = unit === "days" ? "dny" : "měsíce";
		const many = unit === "days" ? "dní" : "měsíců";
		const word = value === 1 ? one : value >= 2 && value <= 4 ? few : many;
		return `${this.count(value)} ${word}`;
	}

	count(value: number) {
		return value.toLocaleString("cs-CZ");
	}

	optionalCount(value: number | null | undefined) {
		return value == null ? "" : this.count(value);
	}

	percent(progress: SDK.BackupRunProgressResponse) {
		if (!progress.totalBytes) return 0;
		return Math.min(100, Math.floor((progress.bytes / progress.totalBytes) * 100));
	}

	progressText(progress: SDK.BackupRunProgressResponse) {
		return [
			`${this.bytes(progress.bytes)} z ${this.bytes(progress.totalBytes)} (${this.percent(progress)} %)`,
			`${progress.transfers.toLocaleString("cs-CZ")} z ${this.files(progress.totalTransfers)}`,
			`zkontrolováno: ${this.count(progress.checks)}`,
			`${this.bytes(progress.speed)}/s`,
		].join(" · ");
	}

	progressMeta(progress: SDK.BackupRunProgressResponse) {
		const parts = [`běží ${this.seconds(progress.elapsed)}`];
		if (progress.eta) parts.push(`zbývá asi ${this.seconds(progress.eta)}`);
		parts.push(`aktualizováno ${this.ago(progress.updatedAt)}`);
		return parts.join(" · ");
	}

	seconds(value: number) {
		const minutes = Math.floor(value / 60);
		if (minutes < 60) return `${minutes} min`;
		const hours = Math.floor(minutes / 60);
		if (hours < 48) return `${hours} h ${minutes % 60} min`;
		return `${Math.floor(hours / 24)} d ${hours % 24} h`;
	}

	details(run: SDK.BackupRunResponse) {
		if (run.status === "running" && run.progress) return null;
		const parts: string[] = [];
		if (run.type === "database") {
			const size = this.bytes(run.bytes);
			if (size) parts.push(size);
		} else {
			const counts: string[] = [];
			if (run.filesChecked != null) counts.push(`zkontrolováno: ${this.count(run.filesChecked)}`);
			if (run.filesTransferred != null)
				counts.push(`nahráno: ${this.count(run.filesTransferred)} (${this.bytes(run.bytes ?? 0)})`);
			if (run.filesTransferred != null || run.filesRemoved != null)
				counts.push(`do smazaných: ${this.count(run.filesRemoved ?? 0)}`);
			if (run.filesPurged != null) counts.push(`trvale smazáno: ${this.count(run.filesPurged)}`);
			if (counts.length) parts.push(counts.join(", "));
		}
		const duration = this.duration(run);
		if (duration) parts.push(duration);
		return parts.join(" · ");
	}
}
