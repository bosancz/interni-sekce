const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

const YOUTUBE_HOSTS = ["youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com"];

const PATH_PREFIXES = ["embed", "shorts", "live", "v", "e"];

export function parseYoutubeVideoId(input: string): string | null {
	const value = input.trim();
	if (YOUTUBE_ID.test(value)) return value;

	let url: URL;
	try {
		url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`);
	} catch {
		return null;
	}

	const host = url.hostname.toLowerCase().replace(/^www\./, "");
	const segments = url.pathname.split("/").filter(Boolean);

	let id: string | null | undefined;
	if (host === "youtu.be") id = segments[0];
	else if (YOUTUBE_HOSTS.includes(host)) {
		if (segments[0] === "watch") id = url.searchParams.get("v");
		else if (PATH_PREFIXES.includes(segments[0])) id = segments[1];
	}

	return id && YOUTUBE_ID.test(id) ? id : null;
}

export function getYoutubeVideoUrl(youtubeId: string): string {
	return `https://www.youtube.com/watch?v=${youtubeId}`;
}

export function getYoutubeEmbedUrl(youtubeId: string): string {
	return `https://www.youtube-nocookie.com/embed/${youtubeId}`;
}

export function getYoutubeThumbnailUrl(youtubeId: string): string {
	return `https://i.ytimg.com/vi/${youtubeId}/mqdefault.jpg`;
}
