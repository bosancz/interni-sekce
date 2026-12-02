import { parseYoutubeVideoId } from "./youtube";

describe("parseYoutubeVideoId", () => {
	const id = "dQw4w9WgXcQ";

	it.each([
		id,
		`https://www.youtube.com/watch?v=${id}`,
		`https://youtube.com/watch?v=${id}&t=42s`,
		`https://m.youtube.com/watch?feature=share&v=${id}`,
		`youtube.com/watch?v=${id}`,
		`https://youtu.be/${id}`,
		`https://youtu.be/${id}?si=abc`,
		`https://www.youtube.com/shorts/${id}`,
		`https://www.youtube.com/embed/${id}`,
		`https://www.youtube.com/live/${id}?feature=share`,
		`https://www.youtube-nocookie.com/embed/${id}`,
		`  https://youtu.be/${id}  `,
	])("reads %s", (input) => {
		expect(parseYoutubeVideoId(input)).toBe(id);
	});

	it.each([
		"",
		"https://example.com/watch?v=dQw4w9WgXcQ",
		"https://www.youtube.com/watch?v=short",
		"https://www.youtube.com/@bosan",
		"https://www.youtube.com/playlist?list=PL123",
		"nesmysl",
	])("rejects %s", (input) => {
		expect(parseYoutubeVideoId(input)).toBeNull();
	});
});
