import { describe, it, expect, vi, afterEach } from "vitest";
import { decodeList, encodeList, share } from "../lib/share";
import { topDeals } from "../lib/topDeals";
import { useBasketStore } from "../stores/basket";
import type { Product, StorePrice } from "../lib/api";

const A = "550e8400-e29b-41d4-a716-446655440000";
const B = "550e8400-e29b-41d4-a716-446655440001";

describe("shared shopping list", () => {
  it("survives the trip through a link", () => {
    const items = [{ productId: A, quantity: 2 }, { productId: B, quantity: 1 }];
    expect(decodeList(encodeList(items))).toEqual(items);
  });

  it("ignores anything that is not a list", () => {
    expect(decodeList("")).toEqual([]);
    expect(decodeList("#main")).toEqual([]);
    expect(decodeList(`#l=<script>*1,${A}*0,${A}*999,${B}*3`)).toEqual([{ productId: B, quantity: 3 }]);
  });

  it("adds to the own list without losing or doubling anything", () => {
    useBasketStore.setState({ items: [{ productId: A, name: "Butter", quantity: 3 }] });
    const incoming = [{ productId: A, name: "Butter", quantity: 1 }, { productId: B, name: "Eier", quantity: 2 }];
    useBasketStore.getState().mergeItems(incoming);
    useBasketStore.getState().mergeItems(incoming); // opened twice
    expect(useBasketStore.getState().items.map((i) => [i.name, i.quantity])).toEqual([["Butter", 3], ["Eier", 2]]);
  });
});

describe("share", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("copies when there is no share sheet, and respects a cancel", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    expect(await share("top", "Text", "https://x")).toBe("copied");
    expect(writeText).toHaveBeenCalledWith("Text\nhttps://x");
    vi.stubGlobal("navigator", { clipboard: { writeText }, share: async () => { throw new DOMException("", "AbortError"); } });
    expect(await share("top", "Text", "https://x")).toBe("cancelled");
    expect(writeText).toHaveBeenCalledTimes(1);
  });
});

describe("topDeals", () => {
  const price = (store: string, cents: number, unit = "kg", isOffer = true) =>
    ({ store_name: store, unit_price_cents: cents, unit_price_formatted: `x €/${unit}`, is_offer: isOffer }) as StorePrice;
  const product = (name: string, ...prices: StorePrice[]) => ({ name, prices }) as Product;

  it("ranks real comparisons only and names every store of a tie", () => {
    const deals = topDeals([
      product("Butter", price("Aldi", 340), price("Penny", 400)),
      product("Limo", price("Penny", 50, "L"), price("REWE", 50, "L"), price("Kaufland", 100, "L")),
      product("Kiwi", price("Penny", 33, "Stück"), price("Aldi", 99, "Stück")),
      product("Mehl", price("Aldi", 59, "kg", false), price("REWE", 200)),
      product("Eis", price("REWE", 115)),
      product("Reis", price("Penny", 200), price("REWE", 200)),
    ]);
    expect(deals.map((d) => [d.product.name, d.pct, d.stores])).toEqual([["Limo", 50, ["Penny", "REWE"]], ["Butter", 15, ["Aldi"]]]);
  });
});
