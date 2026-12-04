/**
 * Lea writes light markdown (bold, headings, lists). The app shows plain text, so this keeps the words and turns
 * the marks into what reads well on a phone (pure, unit tested).
 */
export function plainLea(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/<<choices>>[\s\S]*?<<\/choices>>/g, "")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/^\s*[-*]\s+/gm, "• ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
