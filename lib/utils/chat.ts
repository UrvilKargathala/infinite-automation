import type { ProjectMessage, TicketMessage } from "@/types";

/** The chat after a message is deleted: its text goes, and so does the copy shown inside replies to it. */
export function withDeleted<T extends ProjectMessage | TicketMessage>(messages: T[], id: number): T[] {
  return messages.map((m) => {
    if (m.id === id) return { ...m, deleted: true, text: "", attachments: [] };
    return m.replyToId === id ? { ...m, replyToText: null, replyToDeleted: true } : m;
  });
}
