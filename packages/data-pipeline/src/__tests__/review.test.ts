import { describe, it, expect } from "vitest";
import { rankOffers, priceProblem, CATALOG } from "../catalog.js";
import { matchReviews, classifyNames, MODEL, type Label } from "../classify.js";
import type Anthropic from "@anthropic-ai/sdk";
import type { Offer } from "../types.js";

const offer = (name: string, price: number, unitText: string, baseText?: string): Offer => ({ name, price, unitText, baseText });

describe("priceProblem", () => {
  it("accepts a normal price", () => {
    expect(priceProblem("Butter", 5.16)).toBeNull();
  });

  // Real discounter prices (Aldi Nord, Penny, REWE, 2026-12-23) that were held back by mistake.
  it.each([
    ["Clementinen / Mandarinen", 0.99],
    ["Eiscreme", 1.15],
    ["Zahnpasta", 4.4],
    ["Duschgel", 1.73],
    ["Shampoo", 1.9],
    ["Geschirrspültabs", 0.04],
  ])("accepts a real low price for %s", (product, unitPrice) => {
    expect(priceProblem(product, unitPrice)).toBeNull();
  });

  it("holds a unit price outside the product's plausible range", () => {
    expect(priceProblem("Sahne", 0.4)).toMatch(/außerhalb von 2,00–8,00 €\/L/);
    expect(priceProblem("Eier", 1.5)).toMatch(/außerhalb/);
    expect(priceProblem("Sahne", 9.16)).toMatch(/außerhalb/); // spray cream in a can
  });

  it("holds a jump of more than 3x against last week's price", () => {
    expect(priceProblem("Butter", 15.9, 5.16)).toMatch(/Faktor 3/);
    expect(priceProblem("Butter", 6.0, 5.16)).toBeNull();
  });

  it("gives every catalog product a sane range", () => {
    for (const [name, rule] of Object.entries(CATALOG)) {
      expect(rule.range[0], name).toBeGreaterThan(0);
      expect(rule.range[1], name).toBeGreaterThan(rule.range[0]);
    }
  });
});

describe("rankOffers with review decisions", () => {
  const plain = offer("MILSANI Deutsche Markenbutter", 1.15, "250-g-Packung", "1 kg = 4.60");
  const odd = offer("WEIDEGLÜCK Streichzart", 1.39, "250-g-Packung", "1 kg = 5.56");

  it("ranks matches cheapest per unit first", () => {
    const ranked = rankOffers([offer("LANDLIEBE Butter", 1.99, "250-g-Packung"), plain]);
    expect(ranked.get("Butter")!.map((c) => c.offer.name)).toEqual(["MILSANI Deutsche Markenbutter", "LANDLIEBE Butter"]);
  });

  it("adds offers a person approved and drops ones they rejected", () => {
    const decisions = {
      approved: new Map([["weideglück streichzart", new Set(["Butter"])]]),
      rejected: new Map([["milsani deutsche markenbutter", new Set(["Butter"])]]),
    };
    const ranked = rankOffers([plain, odd], CATALOG, decisions);
    expect(ranked.get("Butter")!.map((c) => c.offer.name)).toEqual(["WEIDEGLÜCK Streichzart"]);
  });

  it("ignores an approval for a product that is not in the catalog", () => {
    const decisions = { approved: new Map([["weideglück streichzart", new Set(["Ketchup"])]]), rejected: new Map() };
    expect(rankOffers([odd], CATALOG, decisions).size).toBe(0);
  });
});

describe("matchReviews (AI vs rules)", () => {
  const labels = (entries: Array<[string, Label]>) => new Map(entries);

  it("suggests a product the rules miss", () => {
    const o = offer("WEIDEGLÜCK Streichzart", 1.39, "250-g-Packung", "1 kg = 5.56");
    const r = matchReviews(new Map([["aldi-nord", [o]]]), labels([["weideglück streichzart", { product: "Butter", confidence: 0.9 }]]));
    expect(r).toEqual([expect.objectContaining({ storeSlug: "aldi-nord", product: "Butter", reason: expect.stringMatching(/keine Regel/) })]);
  });

  it("questions a rule match the AI confidently disagrees with", () => {
    const o = offer("LANDLIEBE Butter", 1.99, "250-g-Packung");
    const r = matchReviews(new Map([["rewe", [o]]]), labels([["landliebe butter", { product: null, confidence: 0.95 }]]));
    expect(r).toEqual([expect.objectContaining({ product: "Butter", reason: expect.stringMatching(/kein „Butter“/) })]);
  });

  it("stays quiet when AI and rules agree, or the AI is unsure", () => {
    const o = offer("LANDLIEBE Butter", 1.99, "250-g-Packung");
    expect(matchReviews(new Map([["rewe", [o]]]), labels([["landliebe butter", { product: "Butter", confidence: 0.99 }]]))).toEqual([]);
    expect(matchReviews(new Map([["rewe", [o]]]), labels([["landliebe butter", { product: null, confidence: 0.5 }]]))).toEqual([]);
  });

  it("asks once per name and product, even when several stores sell it", () => {
    const o = offer("Bananen", 1.99, "je kg");
    const l = labels([["bananen", { product: null, confidence: 0.9 }]]);
    expect(matchReviews(new Map([["rewe", [o]], ["penny", [o]]]), l)).toHaveLength(1);
  });

  it("does not suggest a product the offer cannot be priced as", () => {
    const o = offer("Mystery Box", 4.99, "je Packung");
    expect(matchReviews(new Map([["rewe", [o]]]), labels([["mystery box", { product: "Butter", confidence: 0.9 }]]))).toEqual([]);
  });
});

describe("classifyNames", () => {
  const stub = (responses: Array<{ stop_reason: string; usage: unknown; parsed_output: unknown }>) => {
    const calls: Array<Record<string, unknown>> = [];
    const client = { beta: { messages: { parse: async (p: Record<string, unknown>) => { calls.push(p); return responses.shift(); } } } };
    return { client: client as unknown as Anthropic, calls };
  };
  const items = [
    { key: "landliebe butter", name: "LANDLIEBE Butter" },
    { key: "milka", name: "Milka Schokolade" },
    { key: "weird", name: "Something" },
  ];

  it("keeps only answers naming a real catalog product, clamps confidence", async () => {
    const { client, calls } = stub([{
      stop_reason: "end_turn",
      usage: { input_tokens: 1, output_tokens: 1 },
      parsed_output: { items: [
        { i: 0, product: "Butter", confidence: 1.4 },
        { i: 1, product: null, confidence: 0.9 },
        { i: 2, product: "Ketchup", confidence: 0.8 }, // not in the catalog
        { i: 9, product: "Butter", confidence: 0.9 },    // no such item
      ] },
    }]);
    const out = await classifyNames(client, items);
    expect(out.get("landliebe butter")).toEqual({ product: "Butter", confidence: 1 });
    expect(out.get("milka")).toEqual({ product: null, confidence: 0.9 });
    expect(out.get("weird")).toEqual({ product: null, confidence: 0.8 });
    expect(out.size).toBe(3);
    expect(calls[0]).toMatchObject({ model: MODEL, fallbacks: "default" });
  });

  it("hands every batch to onBatch as it arrives, so a later failure loses nothing", async () => {
    const many = Array.from({ length: 81 }, (_, i) => ({ key: `n${i}`, name: `Item ${i}` }));
    const ok = (n: number) => ({ stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 }, parsed_output: { items: Array.from({ length: n }, (_, i) => ({ i, product: null, confidence: 0.9 })) } });
    const responses = [ok(80)];
    const client = { beta: { messages: { parse: async () => { const r = responses.shift(); if (!r) throw new Error("credit balance too low"); return r; } } } } as unknown as Anthropic;
    const seen: number[] = [];
    await expect(classifyNames(client, many, async (b) => { seen.push(b.size); })).rejects.toThrow(/credit/);
    expect(seen).toEqual([80]); // the first batch was handed over before the second failed
  });

  it("skips a refused batch instead of failing", async () => {
    const { client } = stub([{ stop_reason: "refusal", usage: { input_tokens: 1, output_tokens: 0 }, parsed_output: null }]);
    expect((await classifyNames(client, items)).size).toBe(0);
  });
});

import { isBotCheck, lastComparableCount, offerDrop } from "../runner.js";

describe("pipeline health", () => {
  it("recognises a bot check as blocked, not as our failure", () => {
    expect(isBotCheck('no offer tiles after 20s — page "Nur einen Moment…": Zeig uns, dass du ein Mensch bist.')).toBe(true);
    expect(isBotCheck("aldi-nord: __NEXT_DATA__ not found — page structure changed")).toBe(false);
  });

  it("refuses to write when far fewer offers than last time arrive", () => {
    expect(offerDrop(435, 120)).toMatch(/120 offers.*435/);
    expect(offerDrop(435, 390)).toBeNull(); // normal week-to-week change
    expect(offerDrop(undefined, 5)).toBeNull(); // first run
  });

  // Penny's real counts: the flyer grows on Thursday, so Monday is always smaller than Saturday.
  const runs = [
    { startedAt: new Date("2026-12-12T19:06:00Z"), fetched: 316 }, // Saturday
    { startedAt: new Date("2026-12-09T17:30:00Z"), fetched: 201 }, // Wednesday
  ];
  it("compares a Monday flyer with the last Monday-Wednesday one, not with Saturday's", () => {
    expect(lastComparableCount(runs, "2026-12-14")).toBe(201);
    expect(offerDrop(lastComparableCount(runs, "2026-12-14"), 165)).toBeNull();
    expect(offerDrop(lastComparableCount(runs, "2026-12-14"), 60)).toMatch(/60 offers/);
  });

  it("compares Thursday-Sunday with the last Thursday-Sunday run", () => {
    expect(lastComparableCount(runs, "2026-12-17")).toBe(316);
  });

  it("uses the Berlin day of a run, and the newest run when none is comparable", () => {
    // Sunday 23:30 UTC is already Monday in Berlin.
    expect(lastComparableCount([{ startedAt: new Date("2026-12-13T23:30:00Z"), fetched: 165 }, ...runs], "2026-12-15")).toBe(165);
    expect(lastComparableCount(runs.slice(0, 1), "2026-12-14")).toBe(316);
    expect(lastComparableCount([], "2026-12-14")).toBeUndefined();
  });
});
