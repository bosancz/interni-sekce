import { Component, input, model } from "@angular/core";

@Component({
	selector: "bo-switch",
	templateUrl: "./switch.component.html",
	styleUrl: "./switch.component.scss",
})
export class SwitchComponent {
	checked = model(false);
	disabled = input(false);

	toggle() {
		if (this.disabled()) return;
		this.checked.update((value) => !value);
	}
}
