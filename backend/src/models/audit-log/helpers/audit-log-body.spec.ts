import { AUDIT_LOG_REDACTED, sanitizeAuditLogBody } from "./audit-log-body";

const OPTIONS = { redactedKeys: ["password", "token"], maxStringLength: 5, maxArrayLength: 2, maxDepth: 2 };

describe("sanitizeAuditLogBody", () => {
	it("hides redacted keys regardless of case", () => {
		expect(sanitizeAuditLogBody({ login: "bufon", Password: "x", token: "y" }, OPTIONS)).toEqual({
			login: "bufon",
			Password: AUDIT_LOG_REDACTED,
			token: AUDIT_LOG_REDACTED,
		});
	});

	it("shortens long strings and arrays", () => {
		expect(sanitizeAuditLogBody({ text: "abcdefgh", ids: [1, 2, 3, 4] }, OPTIONS)).toEqual({
			text: "abcde…",
			ids: [1, 2, "… (2)"],
		});
	});

	it("stops at the maximum depth", () => {
		expect(sanitizeAuditLogBody({ a: { b: { c: 1 } } }, OPTIONS)).toEqual({ a: { b: "[…]" } });
	});

	it("returns null for an empty body", () => {
		expect(sanitizeAuditLogBody({}, OPTIONS)).toBeNull();
		expect(sanitizeAuditLogBody(undefined, OPTIONS)).toBeNull();
		expect(sanitizeAuditLogBody({ skipped: undefined }, OPTIONS)).toBeNull();
	});
});
