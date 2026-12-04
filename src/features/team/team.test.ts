import { durationText, inboundName, inboundState, needsAttention, shareText, slaText } from "./team";

// i18n reads the saved language from native storage; English here.
jest.mock("@/lib/storage", () => ({ storage: { getString: () => "en", set: () => undefined }, StorageKeys: { language: "language" } }));

describe("team report text", () => {
  it("says durations the way people do", () => {
    expect(durationText(null)).toBe("—");
    expect(durationText(42.4)).toBe("42 min");
    expect(durationText(150)).toBe("2.5 h");
    expect(durationText(60 * 20)).toBe("20 h");
    expect(durationText(60 * 72)).toBe("3 days");
  });
  it("gives shares and the allowed time", () => {
    expect(shareText(3, 4)).toBe("75%");
    expect(shareText(1, 0)).toBe("—");
    expect(slaText(4)).toBe("4 hours");
    expect(slaText(48)).toBe("2 days");
  });
  it("flags people who need a look", () => {
    expect(needsAttention({ overdue: 0, overdue_tasks: 0, meetings_need_outcome: 0 })).toBe(false);
    expect(needsAttention({ overdue: 0, overdue_tasks: 2, meetings_need_outcome: 0 })).toBe(true);
  });
});

describe("inbound", () => {
  it("names the person and says where they stand", () => {
    expect(inboundName({ name: null, email: "a@b.co", phone: null, company: null })).toBe("a@b.co");
    expect(inboundName({ name: null, email: null, phone: null, company: null })).toBe("Someone");
    expect(inboundState({ worked: true, response_label: "Email reply", waited_minutes: 5 })).toEqual({ label: "Email reply", tone: "success" });
    expect(inboundState({ worked: false, response_label: null, waited_minutes: 180 })).toEqual({ label: "Waiting 3 h", tone: "warning" });
  });
});
