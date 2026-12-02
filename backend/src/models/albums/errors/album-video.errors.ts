export class AlbumVideoNotFoundError extends Error {
	constructor(public readonly videoId: number) {
		super(`Album video ${videoId} not found.`);
		this.name = "AlbumVideoNotFoundError";
	}
}
