export interface AuditLogBodyOptions {
	redactedKeys: string[];
	maxStringLength: number;
	maxArrayLength: number;
	maxDepth: number;
}

export const AUDIT_LOG_REDACTED = "[skryto]";

export function sanitizeAuditLogBody(
	value: Record<string, unknown> | undefined,
	options: AuditLogBodyOptions,
): Record<string, unknown> | null {
	const redacted = new Set(options.redactedKeys.map((key) => key.toLowerCase()));

	const sanitize = (input: unknown, depth: number): unknown => {
		if (input === null || input === undefined) return null;
		if (typeof input === "string") {
			return input.length > options.maxStringLength ? `${input.slice(0, options.maxStringLength)}…` : input;
		}
		if (typeof input === "number" || typeof input === "boolean") return input;
		if (input instanceof Date) return input.toISOString();
		if (Buffer.isBuffer(input)) return `[${input.length} B]`;
		if (depth >= options.maxDepth) return "[…]";
		if (Array.isArray(input)) {
			const items = input.slice(0, options.maxArrayLength).map((item) => sanitize(item, depth + 1));
			if (input.length > options.maxArrayLength) items.push(`… (${input.length - options.maxArrayLength})`);
			return items;
		}
		if (typeof input === "object") {
			const result: Record<string, unknown> = {};
			for (const [key, item] of Object.entries(input as Record<string, unknown>)) {
				if (item === undefined) continue;
				result[key] = redacted.has(key.toLowerCase()) ? AUDIT_LOG_REDACTED : sanitize(item, depth + 1);
			}
			return result;
		}
		return null;
	};

	if (!value) return null;
	const result = sanitize(value, 0) as Record<string, unknown>;
	return Object.keys(result).length ? result : null;
}
