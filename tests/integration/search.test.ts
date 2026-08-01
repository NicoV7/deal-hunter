import { describe, it, expect } from "vitest";
import { planSearch } from "../../lib/search/plan-search";
import { SearchRequestSchema } from "../../lib/search/types";

describe("planSearch", () => {
  it("maps freeform text into a validated SearchRequest via the injected generator", async () => {
    const calls: unknown[] = [];
    const stubGenerateObject = async (opts: Record<string, unknown>) => {
      calls.push(opts);
      // The generator must be called with maxRetries: 0 (hard rule).
      expect(opts.maxRetries).toBe(0);
      return {
        object: {
          query: "iphone 13",
          filters: { priceMax: 400, location: "Seattle", sort: "price_asc" },
        },
      };
    };

    const rawInput = "cheap iphone 13 under 400 near seattle, cheapest first";
    const req = await planSearch(rawInput, "general", {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      generateObject: stubGenerateObject as any,
    });

    expect(calls).toHaveLength(1);
    expect(() => SearchRequestSchema.parse(req)).not.toThrow();
    expect(req.integration).toBe("general");
    expect(req.rawInput).toBe(rawInput);
    expect(req.query).toBe("iphone 13");
    expect(req.filters.priceMax).toBe(400);
    expect(req.filters.location).toBe("Seattle");
    expect(req.filters.sort).toBe("price_asc");
  });
});
