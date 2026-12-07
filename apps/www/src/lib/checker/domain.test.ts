import { describe, expect, it } from "vitest";
import { parseDomainInput } from "./domain";

describe("parseDomainInput", () => {
	it.each([
		["acme.com", "acme.com", "acme.com"],
		["  https://www.Acme.com/pricing?x=1  ", "acme.com", "www.acme.com"],
		["http://shop.acme.co.uk", "shop.acme.co.uk", "shop.acme.co.uk"],
		["acme.com.", "acme.com", "acme.com"],
		["münchen.de", "xn--mnchen-3ya.de", "xn--mnchen-3ya.de"],
	])("accepts %j as %s", (input, domain, host) => {
		expect(parseDomainInput(input)).toEqual({ ok: true, domain, host });
	});

	it.each([
		"",
		"acme",
		"localhost",
		"intranet.local",
		"printer.lan",
		"app.internal",
		"127.0.0.1",
		"http://10.0.0.5/admin",
		"[::1]",
		"0x7f.1",
		"2130706433",
		"ftp://acme.com",
		"javascript:alert(1)",
		"-acme.com",
		"acme..com",
		"acme.123",
	])("rejects %j", (input) => {
		expect(parseDomainInput(input).ok).toBe(false);
	});
});
