import { describe, expect, it } from "vitest";
import { adminNavItems } from "@/lib/admin-nav";

function links(flags: Parameters<typeof adminNavItems>[0]) {
	return adminNavItems(flags).map((item) => [item.title, item.link.to]);
}

const allAdminLinks = [
	["Brands", "/admin"],
	["Reports", "/reports"],
	["Users", "/admin/users"],
	["Workflows", "/admin/workflows"],
	["Tools", "/admin/tools"],
];

const adminLinksWithoutReports = [
	["Brands", "/admin"],
	["Users", "/admin/users"],
	["Workflows", "/admin/workflows"],
	["Tools", "/admin/tools"],
];

const nonAdminFlags = [
	{ isAdmin: false, hasReportAccess: true, reportsEnabled: true },
	{ isAdmin: false, hasReportAccess: true, reportsEnabled: false },
	{ isAdmin: false, hasReportAccess: false, reportsEnabled: true },
	{ isAdmin: false, hasReportAccess: false, reportsEnabled: false },
];

describe("adminNavItems", () => {
	describe("admins", () => {
		it("shows every admin link, Reports included, in order", () => {
			expect(links({ isAdmin: true, hasReportAccess: true, reportsEnabled: true })).toEqual(allAdminLinks);
		});

		it("shows Reports to admins without report access", () => {
			expect(links({ isAdmin: true, hasReportAccess: false, reportsEnabled: true })).toEqual(allAdminLinks);
		});

		it("hides Reports from admins when reports are turned off", () => {
			expect(links({ isAdmin: true, hasReportAccess: true, reportsEnabled: false })).toEqual(adminLinksWithoutReports);
			expect(links({ isAdmin: true, hasReportAccess: false, reportsEnabled: false })).toEqual(adminLinksWithoutReports);
		});
	});

	describe("non-admins", () => {
		it("gives a non-admin with report access only the Reports link", () => {
			expect(links({ isAdmin: false, hasReportAccess: true, reportsEnabled: true })).toEqual([["Reports", "/reports"]]);
		});

		it("shows nothing when reports are turned off", () => {
			expect(links({ isAdmin: false, hasReportAccess: true, reportsEnabled: false })).toEqual([]);
		});

		it("shows nothing without report access", () => {
			expect(links({ isAdmin: false, hasReportAccess: false, reportsEnabled: true })).toEqual([]);
			expect(links({ isAdmin: false, hasReportAccess: false, reportsEnabled: false })).toEqual([]);
		});

		it.each(nonAdminFlags)("never shows an /admin link (%o)", (flags) => {
			for (const item of adminNavItems(flags)) {
				expect(item.link.to.startsWith("/admin")).toBe(false);
			}
		});
	});
});
