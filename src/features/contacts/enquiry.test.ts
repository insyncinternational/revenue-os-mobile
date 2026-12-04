import type { Contact } from "@/types/contact";
import { enquiryRows, leadSourceLabel, leadStatusOf, qualificationOf } from "./enquiry";

// i18n reads the saved language from native storage; English here.
jest.mock("@/lib/storage", () => ({ storage: { getString: () => "en", set: () => undefined }, StorageKeys: { language: "language" } }));

const base: Contact = {
  id: 1, first_name: "Sara", last_name: null, email: null, phone: null, company: null, role: null, region: null, industry: null,
  tier: null, score: null, notes: null, owner_id: null,
};

describe("enquiry", () => {
  it("reads the lead status the web sets, ignoring unknown values", () => {
    expect(leadStatusOf({ custom_fields: { "Lead status": "nurture" } })).toBe("nurture");
    expect(leadStatusOf({ custom_fields: { "Lead status": "Not qualified" } })).toBe("not_qualified");
    expect(leadStatusOf({ custom_fields: { "Lead status": "maybe" } })).toBeNull();
    expect(leadStatusOf({ custom_fields: null })).toBeNull();
    expect(leadStatusOf(null)).toBeNull();
  });

  it("names where a lead came from", () => {
    expect(leadSourceLabel("meta_lead_ad")).toBe("Meta lead ad");
    expect(leadSourceLabel("tiktok_form")).toBe("tiktok form");
    expect(leadSourceLabel(null)).toBeNull();
  });

  it("reads the AI qualification from enrichment, as an object or a string", () => {
    const q = { qualification: { category: "qualified", matter_type: "Visa", urgency: "urgent", urgent_reason: "Hearing Friday", key_dates: ["12 Dec", ""], answers: [{ question: "Budget?", answer: "5k" }, { question: "x" }] } };
    expect(qualificationOf({ enrichment: q })?.category).toBe("qualified");
    expect(qualificationOf({ enrichment: JSON.stringify(q) })?.key_dates).toEqual(["12 Dec"]);
    expect(qualificationOf({ enrichment: JSON.stringify(q) })?.answers).toEqual([{ question: "Budget?", answer: "5k" }]);
    expect(qualificationOf({ enrichment: "{bad" })).toBeNull();
    expect(qualificationOf({ enrichment: { source: "manual" } })).toBeNull();
  });

  it("lists only the filled rows in the web's order, AI rows only with an AI result", () => {
    const c: Contact = {
      ...base,
      lead_source: "website_form",
      practice_area: "Immigration",
      source_campaign: "Winter",
      enrichment: { qualification: { category: "nurture", urgency: "high", language: "Arabic", high_value: true, consultation_format: "video", consultation_timing: "next week" } },
    };
    const { rows } = enquiryRows(c);
    expect(rows.map((r) => r.key)).toEqual(["practice", "source", "campaign", "result", "urgency", "language", "consultation"]);
    expect(rows.find((r) => r.key === "language")?.value).toBe("Arabic · High-value matter");
    expect(rows.find((r) => r.key === "consultation")?.value).toBe("By video, next week");
    // Only "low" urgency and no result/matter/answers: no AI rows at all.
    expect(enquiryRows({ ...base, enrichment: { qualification: { urgency: "urgent", language: "English" } } }).rows).toEqual([]);
    expect(enquiryRows(null)).toEqual({ rows: [], answers: [] });
  });
});
