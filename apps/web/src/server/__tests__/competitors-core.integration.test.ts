import { db } from "@workspace/lib/db/db";
import { competitors } from "@workspace/lib/db/schema";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listCompetitors } from "@/server/competitors-core";
import { createBrand, deleteBrand } from "@/test/integration/stats-fixtures";

const COUNT = 100;
const PAGE_SIZE = 10;

let brandId: string;

beforeAll(async () => {
	brandId = await createBrand();
	await db
		.insert(competitors)
		.values(
			Array.from({ length: COUNT }, (_, i) => ({ brandId, name: `Rival ${i}`, domains: [`rival-${i}.example`] })),
		);
});

afterAll(async () => {
	await deleteBrand(brandId);
});

describe("listing competitors", () => {
	it("reaches every competitor exactly once when paging through ones added together", async () => {
		const listed: string[] = [];
		for (let offset = 0; offset < COUNT; offset += PAGE_SIZE) {
			const { data, total } = await listCompetitors({ brandId, limit: PAGE_SIZE, offset });
			expect(total).toBe(COUNT);
			listed.push(...data.map((competitor) => competitor.id));
		}
		expect(listed).toHaveLength(COUNT);
		expect(new Set(listed).size).toBe(COUNT);
	});
});
