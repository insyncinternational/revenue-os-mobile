/**
 * The backend writes links for the web app ("/bases/12/inbox?item=email:5", "/crm", "/leads/7"). This maps the
 * ones the app has a screen for; anything else returns null and the UI shows no button rather than a dead end.
 * Pure — unit tested. Extended as each milestone adds screens.
 */
export type AppLink = "/inbox" | "/contacts" | "/contacts?view=phone" | "/pipeline" | "/calendar" | "/tasks" | "/notifications" | "/approvals" | "/inbound" | "/campaigns";

function parts(webHref: string): { path: string; query: URLSearchParams } {
  const [rawPath = "", rawQuery = ""] = webHref.split("#")[0]!.split("?");
  const path = rawPath.replace(/^\/bases\/\d+/, "").replace(/\/+$/, "") || "/";
  return { path, query: new URLSearchParams(rawQuery) };
}

export function appLinkFor(webHref: string | null | undefined): AppLink | null {
  if (!webHref) return null;
  const { path, query } = parts(webHref);
  if (path === "/inbox" || path.startsWith("/inbox/")) return "/inbox";
  // Website chats live on the web's Website leads page; on the phone they are inbox conversations.
  if (path === "/website-leads" && query.get("tab") === "chat") return "/inbox";
  if (path === "/inbound" || path.startsWith("/inbound/")) return "/inbound";
  // The app lists campaigns but can't build one.
  if (path === "/campaigns" || /^\/campaigns\/\d+$/.test(path)) return "/campaigns";
  if (path === "/leads" || path.startsWith("/leads/") || path === "/contacts") return "/contacts";
  // The web's calling queue: on the phone, the contacts you can call.
  if (path === "/calls/queue") return "/contacts?view=phone";
  if (path === "/meetings" || path.startsWith("/meetings/") || path === "/calendar") return "/calendar";
  if (path === "/tasks" || ((path === "/crm" || path.startsWith("/crm/")) && query.get("tab") === "tasks")) return "/tasks";
  // Accounts (companies) have no screen on the phone: better no button than the wrong one.
  if ((path === "/crm" || path.startsWith("/crm/")) && query.get("tab") === "accounts") return null;
  if (path === "/crm" || path.startsWith("/crm/") || path === "/pipeline") return "/pipeline";
  if (path === "/notifications") return "/notifications";
  if (path === "/ai-sdr" || path.startsWith("/ai-sdr/") || path === "/ai-agents/approvals") return "/approvals";
  return null;
}

/** The contact a web link points at ("/leads?lead=7", "/leads/7"), if any. */
export function contactIdIn(webHref: string | null | undefined): number | null {
  if (!webHref) return null;
  const { path, query } = parts(webHref);
  if (!(path === "/leads" || path.startsWith("/leads/"))) return null;
  const id = Number(query.get("lead") ?? path.match(/^\/leads\/(\d+)$/)?.[1]);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * The conversation a web inbox link points at, if any: "?item=email:12" → "email:12", and the email-thread form the
 * day plan uses, "?thread=12" → "email:12".
 */
export function conversationIdIn(webHref: string | null | undefined): string | null {
  if (!webHref) return null;
  const { path, query } = parts(webHref);
  const chat = path === "/website-leads" ? query.get("c") : null;
  if (chat) return /^\d+$/.test(chat) ? `website-chat:${chat}` : null;
  if (!(path === "/inbox" || path.startsWith("/inbox/"))) return null;
  const id = query.get("item");
  if (id && /^[a-z-]+:[\w-]+$/.test(id)) return id;
  const thread = query.get("thread");
  return thread && /^\d+$/.test(thread) ? `email:${thread}` : null;
}

/** The meeting a web link points at ("/meetings?meeting=12", "/meetings/room/12"), if any. */
export function meetingIdIn(webHref: string | null | undefined): number | null {
  if (!webHref) return null;
  const { path, query } = parts(webHref);
  if (!(path === "/meetings" || path.startsWith("/meetings/"))) return null;
  const id = Number(query.get("meeting") ?? path.match(/^\/meetings\/room\/(\d+)$/)?.[1]);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** The deal a web CRM link opens ("/crm?deal_id=12", "/crm?deal=12"), if any. */
export function dealIdIn(webHref: string | null | undefined): number | null {
  if (!webHref) return null;
  const { path, query } = parts(webHref);
  if (!(path === "/crm" || path.startsWith("/crm/"))) return null;
  const id = Number(query.get("deal_id") ?? query.get("deal"));
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** The campaign call a web calls link opens ("/calls?tab=history&call_id=12"), if any. */
export function callIdIn(webHref: string | null | undefined): number | null {
  if (!webHref) return null;
  const { path, query } = parts(webHref);
  if (path !== "/calls") return null;
  const id = Number(query.get("call_id"));
  return Number.isInteger(id) && id > 0 ? id : null;
}
