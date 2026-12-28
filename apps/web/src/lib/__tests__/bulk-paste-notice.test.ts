import { describe, expect, it } from "vitest";
import { describeSkipped } from "@/lib/bulk-paste-notice";

describe("describeSkipped", () => {
	it("should say nothing when nothing was dropped", () => {
		expect(describeSkipped({ blank: 0, duplicateOfExisting: [], duplicateInPaste: [], overCapacity: [] })).toBeNull();
	});

	it("should report blank lines", () => {
		expect(describeSkipped({ blank: 4, duplicateOfExisting: [], duplicateInPaste: [], overCapacity: [] })).toBe(
			"Skipped 4 blank lines.",
		);
	});

	it("should use the singular for one blank line", () => {
		expect(describeSkipped({ blank: 1, duplicateOfExisting: [], duplicateInPaste: [], overCapacity: [] })).toBe(
			"Skipped 1 blank line.",
		);
	});

	it("should count both kinds of duplicate together", () => {
		expect(describeSkipped({ blank: 0, duplicateOfExisting: ["a"], duplicateInPaste: ["b"], overCapacity: [] })).toBe(
			"Skipped 2 duplicates.",
		);
	});

	it("should use the singular for one duplicate", () => {
		expect(describeSkipped({ blank: 0, duplicateOfExisting: ["a"], duplicateInPaste: [], overCapacity: [] })).toBe(
			"Skipped 1 duplicate.",
		);
	});

	it("should name duplicates and blank lines together", () => {
		expect(describeSkipped({ blank: 2, duplicateOfExisting: ["a"], duplicateInPaste: [], overCapacity: [] })).toBe(
			"Skipped 1 duplicate and 2 blank lines.",
		);
	});

	it("should leave over-capacity lines out, since they block the paste instead", () => {
		expect(
			describeSkipped({ blank: 0, duplicateOfExisting: [], duplicateInPaste: [], overCapacity: ["b", "c"] }),
		).toBeNull();
	});
});
