export type AuditLogArea = "login" | "events" | "members" | "groups" | "gallery" | "users" | "admin" | "account";

export type AuditLogTarget = "event" | "member" | "album" | "user" | "photoCategory";

export interface AuditLogOperation {
	label: string;
	area: AuditLogArea;
	target?: AuditLogTarget;
	param?: string;
}

export const AuditLogAreas: Record<AuditLogArea, string> = {
	login: "Přihlášení",
	events: "Akce",
	members: "Členové",
	groups: "Oddíly",
	gallery: "Fotogalerie",
	users: "Uživatelé",
	admin: "Administrace",
	account: "Účet",
};

const event = (label: string): AuditLogOperation => ({ label, area: "events", target: "event", param: "eventId" });
const member = (label: string): AuditLogOperation => ({
	label,
	area: "members",
	target: "member",
	param: "memberId",
});
const album = (label: string): AuditLogOperation => ({ label, area: "gallery", target: "album", param: "albumId" });
const photo = (label: string): AuditLogOperation => ({ label, area: "gallery" });
const group = (label: string): AuditLogOperation => ({ label, area: "groups" });
const user = (label: string): AuditLogOperation => ({ label, area: "users", target: "user", param: "userId" });
const admin = (label: string): AuditLogOperation => ({ label, area: "admin" });
const account = (label: string): AuditLogOperation => ({ label, area: "account" });
const login = (label: string): AuditLogOperation => ({ label, area: "login" });

export const AuditLogOperations: Record<string, AuditLogOperation> = {
	loginUsingCredentials: login("Přihlášení heslem"),
	loginUsingGoogle: login("Přihlášení přes Google"),
	loginUsingLink: login("Přihlášení odkazem z e-mailu"),
	sendLoginLink: login("Odeslání přihlašovacího odkazu"),
	logout: login("Odhlášení"),

	createEvent: event("Vytvoření akce"),
	updateEvent: event("Úprava akce"),
	deleteEvent: event("Smazání akce"),
	restoreEvent: event("Obnovení akce"),
	deleteEventPermanent: event("Trvalé smazání akce"),
	leadEvent: event("Převzetí vedení akce"),
	submitEvent: event("Podání akce ke schválení"),
	rejectEvent: event("Vrácení akce k úpravám"),
	publishEvent: event("Zařazení akce do programu"),
	unpublishEvent: event("Odebrání akce z programu"),
	cancelEvent: event("Zrušení akce"),
	uncancelEvent: event("Obnovení zrušené akce"),
	addEventAttendee: event("Přidání účastníka akce"),
	updateEventAttendee: event("Úprava účastníka akce"),
	deleteEventAttendee: event("Odebrání účastníka akce"),
	addEventLeader: event("Přidání vedoucího akce"),
	updateEventLeadersOrder: event("Změna pořadí vedoucích akce"),
	addEventExpense: event("Přidání výdaje akce"),
	updateEventExpense: event("Úprava výdaje akce"),
	deleteEventExpense: event("Smazání výdaje akce"),
	saveEventRegistration: event("Nahrání přihlášky"),
	generateEventRegistration: event("Vygenerování přihlášky"),
	deleteEventRegistration: event("Smazání přihlášky"),
	updateEventReport: event("Úprava reportu"),
	publishEventReport: event("Odeslání reportu"),
	unpublishEventReport: event("Zrušení odeslání reportu"),
	sendEventAnnouncement: event("Odeslání ohlášky"),
	markAnnouncementSent: event("Označení ohlášky za odeslanou"),
	unmarkAnnouncementSent: event("Zrušení označení ohlášky"),
	markAccountingSent: event("Označení účtování za odevzdané"),
	unmarkAccountingSent: event("Zrušení označení účtování"),

	createMember: member("Vytvoření člena"),
	updateMember: member("Úprava člena"),
	deleteMember: member("Smazání člena"),
	restoreMember: member("Obnovení člena"),
	deleteMemberPermanent: member("Trvalé smazání člena"),
	mergeMember: member("Sloučení členů"),
	createContact: member("Přidání kontaktu"),
	updateContact: member("Úprava kontaktu"),
	deleteContact: member("Smazání kontaktu"),
	uploadInsuranceCard: member("Nahrání kartičky pojištěnce"),
	deleteInsuranceCard: member("Smazání kartičky pojištěnce"),
	updateMemberMembership: { label: "Zápis příspěvku", area: "members", target: "member", param: "id" },
	updateMemberProfilePhoto: member("Nastavení profilové fotky"),
	deleteMemberProfilePhoto: member("Smazání profilové fotky"),
	createGroupMembership: member("Přidání členství v oddílu"),
	updateGroupMembership: member("Úprava členství v oddílu"),
	deleteGroupMembership: member("Smazání členství v oddílu"),
	createMemberAchievement: member("Přidání ocenění"),
	deleteMemberAchievement: member("Odebrání ocenění"),
	createMemberTraining: member("Přidání školení"),
	updateMemberTraining: member("Úprava školení"),
	deleteMemberTraining: member("Smazání školení"),
	createMembersTrainings: { label: "Hromadné přidání školení", area: "members" },

	createGroup: group("Vytvoření oddílu"),
	updateGroup: group("Úprava oddílu"),
	deleteGroup: group("Smazání oddílu"),
	restoreGroup: group("Obnovení oddílu"),
	permanentlyDeleteGroup: group("Trvalé smazání oddílu"),
	uploadGroupProfilePhoto: group("Nahrání fotky oddílu"),
	deleteGroupProfilePhoto: group("Smazání fotky oddílu"),

	createAlbum: album("Vytvoření alba"),
	updateAlbum: album("Úprava alba"),
	deleteAlbum: album("Smazání alba"),
	restoreAlbum: album("Obnovení alba"),
	deleteAlbumPermanent: album("Trvalé smazání alba"),
	publishAlbum: album("Publikování alba"),
	unpublishAlbum: album("Zrušení publikování alba"),
	uploadAlbumChronicle: album("Nahrání kroniky"),
	deleteAlbumChronicle: album("Smazání kroniky"),
	reorderAlbumPhotos: album("Změna pořadí fotek"),
	setAlbumTitlePhoto: { label: "Nastavení titulní fotky", area: "gallery", target: "album", param: "id" },
	createAlbumVideo: album("Přidání videa"),
	updateAlbumVideo: album("Úprava videa"),
	deleteAlbumVideo: album("Smazání videa"),
	createPhoto: photo("Nahrání fotky"),
	updatePhoto: photo("Úprava fotky"),
	rotatePhoto: photo("Otočení fotky"),
	deletePhoto: photo("Smazání fotky"),
	restorePhoto: photo("Obnovení fotky"),
	deletePhotoPermanent: photo("Trvalé smazání fotky"),
	updatePhotoFace: photo("Přiřazení obličeje"),
	resetPhotoFaceAssignment: photo("Zrušení přiřazení obličeje"),
	deletePhotoFace: photo("Smazání obličeje"),

	createUser: user("Vytvoření uživatele"),
	updateUser: user("Úprava uživatele"),
	deleteUser: user("Smazání uživatele"),
	restoreUser: user("Obnovení uživatele"),
	deleteUserPermanent: user("Trvalé smazání uživatele"),
	setUserPassword: user("Nastavení hesla"),
	impersonateUser: user("Přihlášení za jiného uživatele"),

	saveBoardMember: admin("Úprava vedení skupiny"),
	deleteBoardMember: admin("Odebrání z vedení skupiny"),
	updateBoardMembersOrder: admin("Změna pořadí vedení skupiny"),
	updatePaymentSettings: admin("Úprava platebních údajů"),
	enqueueFaceDetectionBatch: admin("Spuštění detekce obličejů"),
	updateFaceMatchingSettings: admin("Úprava přiřazování obličejů"),
	runFaceMatching: admin("Spuštění přiřazování obličejů"),
	enqueuePhotoContentBatch: admin("Spuštění detekce obsahu fotek"),
	createPhotoCategory: { label: "Vytvoření kategorie fotek", area: "admin", target: "photoCategory" },
	updatePhotoCategory: {
		label: "Úprava kategorie fotek",
		area: "admin",
		target: "photoCategory",
		param: "categoryId",
	},
	deletePhotoCategory: admin("Smazání kategorie fotek"),

	updateNotificationSetting: account("Nastavení notifikací"),
	testNotificationDevice: account("Testovací notifikace"),
	deleteNotificationDevice: account("Odebrání zařízení pro notifikace"),
	sendBugReport: account("Nahlášení chyby"),
};
