export interface BackupSettings {
	databaseKeepDays: number | null;
	databaseKeepMonths: number | null;
	databaseExcludeTableData: string[];
	filesKeepDeletedDays: number | null;
	filesExclude: string[];
	filesOverwrite: string[];
}
