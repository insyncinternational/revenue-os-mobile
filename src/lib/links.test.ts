import { appLinkFor, callIdIn, contactIdIn, conversationIdIn, dealIdIn, meetingIdIn } from "./links";

describe("conversationIdIn", () => {
  it("reads the conversation from a web inbox link", () => {
    expect(conversationIdIn("/bases/3/inbox?item=email:12")).toBe("email:12");
    expect(conversationIdIn("/inbox?item=website-chat:7")).toBe("website-chat:7");
    expect(conversationIdIn("/inbox?thread=5")).toBe("email:5");
    expect(conversationIdIn("/inbox?thread=abc")).toBeNull();
    expect(conversationIdIn("/inbox")).toBeNull();
    expect(conversationIdIn("/crm?item=email:1")).toBeNull();
    expect(conversationIdIn("/bases/3/website-leads?tab=chat&view=inbox&c=41")).toBe("website-chat:41");
    expect(conversationIdIn("/website-leads?tab=chat&c=x")).toBeNull();
  });
});

describe("appLinkFor", () => {
  it("maps web links the app has screens for", () => {
    expect(appLinkFor("/bases/12/inbox?item=email%3A5")).toBe("/inbox");
    expect(appLinkFor("/inbox")).toBe("/inbox");
    expect(appLinkFor("/leads/7")).toBe("/contacts");
    expect(appLinkFor("/calls/queue")).toBe("/contacts?view=phone");
    expect(appLinkFor("/bases/3/crm?tab=deals")).toBe("/pipeline");
    expect(appLinkFor("/crm?tab=pipeline")).toBe("/pipeline");
    expect(appLinkFor("/crm?tab=tasks")).toBe("/tasks");
    // Accounts have no screen on the phone.
    expect(appLinkFor("/bases/3/crm?tab=accounts&account=7")).toBeNull();
    expect(appLinkFor("/meetings")).toBe("/calendar");
    expect(appLinkFor("/meetings?meeting=12")).toBe("/calendar");
    expect(appLinkFor("/notifications")).toBe("/notifications");
    expect(appLinkFor("/ai-agents/approvals")).toBe("/approvals");
    expect(appLinkFor("/bases/2/ai-agents/approvals?action=9")).toBe("/approvals");
    expect(appLinkFor("/inbound")).toBe("/inbound");
    expect(appLinkFor("/bases/3/website-leads?tab=chat")).toBe("/inbox");
    expect(appLinkFor("/campaigns/14")).toBe("/campaigns");
    expect(appLinkFor("/crm?deal_id=4")).toBe("/pipeline");
  });
  it("returns null for screens the app doesn't have", () => {
    expect(appLinkFor("/campaigns/new")).toBeNull();
    expect(appLinkFor("/bases/12/workflows")).toBeNull();
    expect(appLinkFor("/website-leads?tab=forms")).toBeNull();
    expect(appLinkFor("/calls?tab=analytics")).toBeNull();
    expect(appLinkFor("")).toBeNull();
    expect(appLinkFor(null)).toBeNull();
  });
});

describe("contactIdIn", () => {
  it("finds the contact a link opens", () => {
    expect(contactIdIn("/leads?lead=7")).toBe(7);
    expect(contactIdIn("/bases/3/leads/12")).toBe(12);
    expect(contactIdIn("/leads")).toBeNull();
    expect(contactIdIn("/leads?lead=abc")).toBeNull();
    expect(contactIdIn("/crm?lead=7")).toBeNull();
    expect(contactIdIn(null)).toBeNull();
  });
});

describe("meetingIdIn", () => {
  it("finds the meeting a link opens", () => {
    expect(meetingIdIn("/meetings?meeting=12")).toBe(12);
    expect(meetingIdIn("/bases/4/meetings/room/9")).toBe(9);
    expect(meetingIdIn("/meetings")).toBeNull();
    expect(meetingIdIn("/crm?meeting=12")).toBeNull();
    expect(meetingIdIn(null)).toBeNull();
  });
});

describe("dealIdIn", () => {
  it("finds the deal a CRM link opens", () => {
    expect(dealIdIn("/bases/3/crm?deal_id=12")).toBe(12);
    expect(dealIdIn("/crm?deal=5")).toBe(5);
    expect(dealIdIn("/crm?tab=deals")).toBeNull();
    expect(dealIdIn("/leads?deal_id=5")).toBeNull();
  });
});

describe("callIdIn", () => {
  it("finds the campaign call a calls link opens", () => {
    expect(callIdIn("/calls?tab=history&call_id=88")).toBe(88);
    expect(callIdIn("/calls?tab=analytics")).toBeNull();
    expect(callIdIn("/crm?call_id=88")).toBeNull();
  });
});
