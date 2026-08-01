import { describe, it, expect } from "vitest";
import { mapMcpResultToRawListings } from "../../lib/marketplace/mcp-client";
import { RawListingSchema } from "../../lib/marketplace/schema";

describe("mapMcpResultToRawListings (pure)", () => {
  const sampleItems = [
    {
      id: "fb_1001",
      title: "iPhone 13 128GB Blue",
      price: 380,
      url: "https://www.facebook.com/marketplace/item/1001",
      images: ["https://scontent.example/1.jpg"],
      location: "Seattle, WA",
      description: "Great condition, unlocked",
      condition: "good",
    },
    {
      // alternate field names the mapper should also understand
      fbListingId: "fb_1002",
      name: "Herman Miller Aeron Chair",
      price: "$650",
      listingUrl: "https://www.facebook.com/marketplace/item/1002",
      imageUrls: ["https://scontent.example/2.jpg"],
      location: "Bellevue, WA",
    },
  ];

  it("maps an MCP CallToolResult text block into valid RawListings", () => {
    const mcpResult = {
      content: [{ type: "text", text: JSON.stringify(sampleItems) }],
    };
    const out = mapMcpResultToRawListings(mcpResult);
    expect(out).toHaveLength(2);
    // every item validates against the shared contract
    for (const item of out) {
      expect(() => RawListingSchema.parse(item)).not.toThrow();
    }
    expect(out[0].fbListingId).toBe("fb_1001");
    expect(out[0].title).toBe("iPhone 13 128GB Blue");
    expect(out[0].price).toBe(380);
    expect(out[0].integration).toBe("general");
    expect(out[0].currency).toBe("USD");
    // second item: alternate keys + "$650" string normalized to number
    expect(out[1].fbListingId).toBe("fb_1002");
    expect(out[1].title).toBe("Herman Miller Aeron Chair");
    expect(out[1].price).toBe(650);
  });

  it("maps a plain array of items", () => {
    const out = mapMcpResultToRawListings(sampleItems);
    expect(out).toHaveLength(2);
    expect(out.map((l) => l.fbListingId)).toEqual(["fb_1001", "fb_1002"]);
  });

  it("drops rows missing required fields but keeps valid ones", () => {
    const items = [
      { id: "fb_ok", title: "Valid", url: "https://x/item/1" },
      { title: "no id", url: "https://x/item/2" }, // missing id -> dropped
    ];
    const out = mapMcpResultToRawListings({
      content: [{ type: "text", text: JSON.stringify(items) }],
    });
    expect(out).toHaveLength(1);
    expect(out[0].fbListingId).toBe("fb_ok");
  });

  it("throws a clear error when the payload is not results-shaped", () => {
    expect(() => mapMcpResultToRawListings({ nonsense: true })).toThrow();
  });
});
