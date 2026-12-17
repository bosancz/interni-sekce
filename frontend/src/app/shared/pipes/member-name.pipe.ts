import { Pipe, PipeTransform } from "@angular/core";
import { getMemberName, MemberNameFields } from "src/helpers/member-name";

@Pipe({
	name: "memberName",
})
export class MemberNamePipe implements PipeTransform {
	transform(member: MemberNameFields | null | undefined): string {
		return getMemberName(member);
	}
}
