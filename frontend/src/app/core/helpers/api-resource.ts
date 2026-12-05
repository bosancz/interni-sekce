import {
	afterNextRender,
	DestroyRef,
	ElementRef,
	ErrorHandler,
	inject,
	resource,
	ResourceLoaderParams,
	ResourceRef,
} from "@angular/core";
import { fromEvent, merge, Observable } from "rxjs";
import { filter } from "rxjs/operators";
import axios from "axios";
import { ApiService } from "src/app/core/services/api.service";

export interface ApiResourceOptions<T, P> {
	params?: () => P;
	loader: (params: ResourceLoaderParams<P>) => Promise<T>;
	reloadOnPageEnter?: boolean;
	reloadOnApiReload?: boolean;
	reloadOnFocus?: boolean;
}

export function apiResource<T, P = void>(options: ApiResourceOptions<T, P>): ResourceRef<T | undefined> {
	const api = inject(ApiService);
	const host = inject<ElementRef<HTMLElement>>(ElementRef);
	const destroyRef = inject(DestroyRef);
	const errorHandler = inject(ErrorHandler);

	const ref = resource({
		params: options.params,
		loader: (params) =>
			options.loader(params).catch((err) => {
				if (!axios.isCancel(err)) errorHandler.handleError(err);
				throw err;
			}),
	});

	const triggers: Observable<unknown>[] = [];

	if (options.reloadOnApiReload !== false) triggers.push(api.reloads);

	if (options.reloadOnFocus !== false) {
		triggers.push(
			fromEvent(document, "visibilitychange").pipe(filter(() => document.visibilityState === "visible")),
		);
	}

	const subscription = merge(...triggers).subscribe(() => ref.reload());
	destroyRef.onDestroy(() => subscription.unsubscribe());

	if (options.reloadOnPageEnter !== false) {
		afterNextRender(() => {
			const page = host.nativeElement.closest(".ion-page");
			if (!page) return;

			let left = false;
			const onLeave = () => (left = true);
			const onEnter = () => {
				if (!left) return;
				left = false;
				ref.reload();
			};

			page.addEventListener("ionViewWillLeave", onLeave);
			page.addEventListener("ionViewWillEnter", onEnter);
			destroyRef.onDestroy(() => {
				page.removeEventListener("ionViewWillLeave", onLeave);
				page.removeEventListener("ionViewWillEnter", onEnter);
			});
		});
	}

	return ref;
}
