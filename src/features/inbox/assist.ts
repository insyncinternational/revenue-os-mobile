/**
 * Where a conversation's Reply Agent help lives (pure, unit tested): email threads have their own routes, WhatsApp
 * and LinkedIn conversations are keyed by contact. Other conversations (website chat, campaign emails without a
 * thread) have none.
 */
import type { InboxItem } from "@/types/inbox";

export function assistPath(item: Pick<InboxItem, "id" | "channel" | "thread_id">): string | null {
  if (item.channel === "email" && item.thread_id) return `/inbox/threads/${item.thread_id}`;
  if (/^event:(whatsapp|linkedin):\d+$/.test(item.id)) return `/inbox/unified/${encodeURIComponent(item.id)}`;
  return null;
}
