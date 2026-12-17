export interface MemberNameFields {
	nickname?: string | null;
	firstName?: string | null;
	lastName?: string | null;
}

export function getMemberName(member: MemberNameFields | null | undefined): string {
	if (!member) return "";
	return member.nickname || member.firstName || member.lastName || "?";
}
