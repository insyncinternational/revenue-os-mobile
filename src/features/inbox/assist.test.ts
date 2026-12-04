import { assistPath } from "./assist";

describe("assistPath", () => {
  it("uses the email thread", () => {
    expect(assistPath({ id: "email:145", channel: "email", thread_id: 145 })).toBe("/inbox/threads/145");
  });
  it("uses the contact for WhatsApp and LinkedIn", () => {
    expect(assistPath({ id: "event:whatsapp:4790", channel: "whatsapp", thread_id: null })).toBe("/inbox/unified/event%3Awhatsapp%3A4790");
    expect(assistPath({ id: "event:linkedin:12", channel: "linkedin", thread_id: null })).toBe("/inbox/unified/event%3Alinkedin%3A12");
  });
  it("has none for other conversations", () => {
    expect(assistPath({ id: "website-chat:25", channel: "website_chat", thread_id: null })).toBeNull();
    expect(assistPath({ id: "email-activity:email:3:9", channel: "email", thread_id: null })).toBeNull();
  });
});
