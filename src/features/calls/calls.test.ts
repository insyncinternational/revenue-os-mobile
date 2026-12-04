import { actionItemsOf, callLength, callOutcomeLabel, callResultOf, transcriptLines } from "./calls";

// i18n reads the saved language from native storage; English here.
jest.mock("@/lib/storage", () => ({ storage: { getString: () => "en", set: () => undefined }, StorageKeys: { language: "language" } }));

describe("callOutcomeLabel", () => {
  it("names known outcomes and hides unknown", () => {
    expect(callOutcomeLabel("meeting_booked")).toBe("Meeting booked");
    expect(callOutcomeLabel("no_decision")).toBe("No decision");
    expect(callOutcomeLabel("unknown")).toBeNull();
    expect(callOutcomeLabel(null)).toBeNull();
    expect(callOutcomeLabel("left_message")).toBe("left message");
  });
});

describe("callLength", () => {
  it("formats minutes and hours", () => {
    expect(callLength(245)).toBe("4:05");
    expect(callLength(3723)).toBe("1:02:03");
    expect(callLength(0)).toBeNull();
    expect(callLength(null)).toBeNull();
  });
});

describe("transcriptLines", () => {
  it("reads JSON speaker lines", () => {
    expect(transcriptLines('[{"role":"agent","message":"Hi"},{"role":"user","message":" "},{"role":"user","message":"Hello"}]')).toEqual([
      { role: "agent", message: "Hi" },
      { role: "user", message: "Hello" },
    ]);
  });
  it("keeps plain text as one line", () => {
    expect(transcriptLines("Agent: hi\nUser: hello")).toEqual([{ role: "", message: "Agent: hi\nUser: hello" }]);
    expect(transcriptLines("[not json")).toEqual([{ role: "", message: "[not json" }]);
    expect(transcriptLines("  ")).toEqual([]);
  });
});

describe("actionItemsOf", () => {
  it("reads arrays and JSON strings", () => {
    expect(actionItemsOf('[{"task":"Send quote","owner":"Sam","due":"Friday"}]')).toEqual([{ task: "Send quote", owner: "Sam", due: "Friday" }]);
    expect(actionItemsOf(["Call back", ""])).toEqual([{ task: "Call back" }]);
    expect(actionItemsOf("oops")).toEqual([]);
    expect(actionItemsOf(null)).toEqual([]);
  });
});

describe("callResultOf", () => {
  it("is null without anything to show", () => {
    expect(callResultOf(null)).toBeNull();
    expect(callResultOf({ outcome: "unknown" })).toBeNull();
  });
  it("cleans the fields", () => {
    expect(callResultOf({ summary: " Good call ", outcome: "interested", qualification_score: "72.4" as unknown as number, pain_points: ["Price", 3 as unknown as string] })).toEqual({
      summary: "Good call",
      outcome: "interested",
      sentiment: null,
      next_action: null,
      pain_points: ["Price"],
      objections: [],
      action_items: [],
      qualification_score: 72,
    });
  });
});
