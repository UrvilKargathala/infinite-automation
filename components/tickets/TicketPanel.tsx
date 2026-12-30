"use client";

import { pillStyle } from "@/lib/utils/color";
import { confirmDialog } from "@/components/ui/ConfirmDialog";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { X, Trash2, Paperclip, Send, Pencil, Check, Reply, Forward, Copy, MoreVertical, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { useUserStore } from "@/lib/store/useUserStore";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { useChatAttachments } from "@/lib/hooks/useChatAttachments";
import { TICKET_UNREAD_QUERY_KEY } from "@/lib/hooks/useTicketUnread";
import { AttachmentList } from "@/components/chat/AttachmentList";
import { PendingAttachments } from "@/components/chat/PendingAttachments";
import { withDeleted } from "@/lib/utils/chat";
import { ChatBackdrop } from "@/components/chat/ChatBackdrop";
import type { Ticket, TicketMessage, TicketStatus, TicketCategory, TicketPriority, Attachment } from "@/types";
import { Select } from "@/components/ui/Select";
import { DatePicker } from "@/components/ui/DatePicker";
import { useAssignees } from "@/lib/hooks/useAssignees";

const categories: TicketCategory[] = ["Installation", "Repair", "Maintenance", "General"];
const priorities: TicketPriority[] = ["Low", "Medium", "High", "Urgent"];
const statuses: TicketStatus[] = ["Open", "In Progress", "On Hold", "Resolved", "Closed"];

const priorityColors: Record<TicketPriority, string> = {
  Low: "#64748B",
  Medium: "#1C5FCC",
  High: "#F59E0B",
  Urgent: "#EF4444",
};

function dateLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yest = new Date();
  yest.setDate(today.getDate() - 1);
  const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  if (sameDay(d, today)) return "Today";
  if (sameDay(d, yest)) return "Yesterday";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

function highlight(text: string, query: string) {
  if (!query.trim()) return text;
  const parts = text.split(new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi"));
  return parts.map((part, i) =>
    part.toLowerCase() === query.trim().toLowerCase() ? (
      <mark key={i} className="bg-brand-tint text-text-primary rounded-sm">{part}</mark>
    ) : (
      part
    )
  );
}

async function fetchMessages(ticketId: number): Promise<TicketMessage[]> {
  const res = await fetch(`/api/tickets/${ticketId}/messages`);
  if (!res.ok) throw new Error("Failed to load messages");
  return res.json();
}

interface Props {
  open: boolean;
  onClose: () => void;
  ticket: Ticket | null;
  tickets: Ticket[];
  onSave: (id: number, data: Partial<Omit<Ticket, "id">>) => void;
  onDelete: (id: number) => void;
}

export function TicketPanel({ open, onClose, ticket, tickets, onSave, onDelete }: Props) {
  const queryClient = useQueryClient();
  const { users, fetchAll: fetchUsers } = useUserStore();
  const myId = useAuthStore((s) => s.user?.id);
  const listRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const [editing, setEditing] = useState(false);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const files = useChatAttachments(ticket ? `ticket-${ticket.id}` : null);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<TicketMessage | null>(null);
  const [forwardingMsg, setForwardingMsg] = useState<TicketMessage | null>(null);
  const [menuOpenId, setMenuOpenId] = useState<number | null>(null);
  const [preview, setPreview] = useState<{ images: Attachment[]; index: number } | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [editingMsgId, setEditingMsgId] = useState<number | null>(null);
  const [editText, setEditText] = useState("");

  // Edit-fields local state (reuses the same shape as TicketModal's form)
  const [form, setForm] = useState<Omit<Ticket, "id"> | null>(null);
  const { names: assignees } = useAssignees(form?.assigned ?? ticket?.assigned);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  useEffect(() => {
    if (ticket) {
      setForm({
        customerId: ticket.customerId, subject: ticket.subject, name: ticket.name, company: ticket.company, email: ticket.email, phone: ticket.phone,
        category: ticket.category, priority: ticket.priority, status: ticket.status, assigned: ticket.assigned,
        lastContact: ticket.lastContact,
      });
    }
    setEditing(false);
    setText("");
    files.clear();
    setReplyingTo(null);
    setSearchOpen(false);
    setSearchQuery("");
  }, [ticket?.id]);

  const { data: messages = [] } = useQuery({
    queryKey: ["ticket-messages", ticket?.id],
    queryFn: () => fetchMessages(ticket!.id),
    enabled: !!ticket && open,
    refetchInterval: 3000,
  });

  type SendPayload = { text: string; attachments: Attachment[]; replyTo: TicketMessage | null };
  const sendMutation = useMutation({
    mutationFn: async (p: SendPayload) => {
      const res = await fetch(`/api/tickets/${ticket!.id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: p.text, attachments: p.attachments, replyToId: p.replyTo?.id ?? null }),
      });
      if (!res.ok) throw new Error("Failed to send");
      return res.json() as Promise<TicketMessage>;
    },
    onSuccess: (msg) => {
      queryClient.setQueryData<TicketMessage[]>(["ticket-messages", ticket?.id], (prev = []) =>
        prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
      );
    },
    onError: (_err, p) => {
      setText((cur) => (cur.trim() ? cur : p.text));
      files.restore(p.attachments);
      setReplyingTo((cur) => cur ?? p.replyTo);
      toast.error("Message not sent — try again");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (messageId: number) => {
      const res = await fetch(`/api/tickets/${ticket!.id}/messages/${messageId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete");
    },
    onSuccess: (_void, messageId) => {
      queryClient.setQueryData<TicketMessage[]>(["ticket-messages", ticket?.id], (prev = []) =>
        withDeleted(prev, messageId)
      );
      setReplyingTo((cur) => (cur?.id === messageId ? null : cur));
    },
    onError: () => toast.error("You can only delete your own messages"),
  });

  const editMutation = useMutation({
    mutationFn: async ({ messageId, text: newText }: { messageId: number; text: string }) => {
      const res = await fetch(`/api/tickets/${ticket!.id}/messages/${messageId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: newText }),
      });
      if (!res.ok) throw new Error("Failed to edit");
      return { messageId, text: newText };
    },
    onSuccess: ({ messageId, text: newText }) => {
      queryClient.setQueryData<TicketMessage[]>(["ticket-messages", ticket?.id], (prev = []) =>
        prev.map((m) => (m.id === messageId ? { ...m, text: newText, edited: true } : m))
      );
      setEditingMsgId(null);
    },
    onError: () => toast.error("Failed to edit message"),
  });

  const forwardMutation = useMutation({
    mutationFn: async ({ targetTicketId, msg }: { targetTicketId: number; msg: TicketMessage }) => {
      const res = await fetch(`/api/tickets/${targetTicketId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: msg.text, attachments: msg.attachments, isForwarded: true }),
      });
      if (!res.ok) throw new Error("Failed to forward");
      return targetTicketId;
    },
    onSuccess: (targetTicketId) => {
      queryClient.invalidateQueries({ queryKey: ["ticket-messages", targetTicketId] });
      toast.success("Message forwarded");
      setForwardingMsg(null);
    },
    onError: () => toast.error("Failed to forward message"),
  });

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length]);

  // Reading the chat clears this ticket's unread badge — re-marked as messages arrive while it's open.
  useEffect(() => {
    if (!open || !ticket) return;
    fetch(`/api/tickets/${ticket.id}/messages/read`, { method: "POST" })
      .then(() => queryClient.invalidateQueries({ queryKey: TICKET_UNREAD_QUERY_KEY }))
      .catch(() => {});
  }, [open, ticket?.id, messages.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (preview) setPreview(null);
        else if (searchOpen) { setSearchOpen(false); setSearchQuery(""); }
        else onClose();
      } else if (preview && e.key === "ArrowLeft") {
        setPreview((p) => (p ? { ...p, index: (p.index - 1 + p.images.length) % p.images.length } : p));
      } else if (preview && e.key === "ArrowRight") {
        setPreview((p) => (p ? { ...p, index: (p.index + 1) % p.images.length } : p));
      }
    }
    if (open) document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open, onClose, preview, searchOpen]);

  useEffect(() => {
    if (menuOpenId === null) return;
    function handle(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpenId(null);
    }
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, [menuOpenId]);

  const grouped = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? messages.filter((m) => !m.deleted && m.text.toLowerCase().includes(q))
      : messages;
    const map = new Map<string, TicketMessage[]>();
    for (const m of filtered) {
      const key = dateLabel(m.createdAt);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(m);
    }
    return [...map.entries()];
  }, [messages, searchQuery]);

  const mentionMatches = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return users.filter((u) => u.status === "Active" && u.fullName.toLowerCase().includes(q)).slice(0, 6);
  }, [mentionQuery, users]);

  function handleTextChange(value: string) {
    setText(value);
    const caretMention = value.match(/@([^\s@]*)$/);
    setMentionQuery(caretMention ? caretMention[1] : null);
  }

  function insertMention(fullName: string) {
    setText((t) => t.replace(/@([^\s@]*)$/, `@${fullName} `));
    setMentionQuery(null);
  }

  function handleFilePick(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (picked.length > 0) files.addFiles(picked);
  }

  /** Pasting a screenshot or copied file into the message box attaches it. */
  function handlePaste(e: React.ClipboardEvent) {
    const pasted = Array.from(e.clipboardData.files);
    if (pasted.length === 0) return;
    e.preventDefault();
    files.addFiles(pasted);
  }

  function handleSend() {
    if ((!text.trim() && files.pending.length === 0) || files.busy) return;
    // Clear the composer straight away so typing the next message isn't wiped when this one lands.
    const payload = { text: text.trim(), attachments: files.pending, replyTo: replyingTo };
    setText("");
    files.clear();
    setReplyingTo(null);
    sendMutation.mutate(payload);
  }

  function handleStatusChange(status: TicketStatus) {
    if (!ticket) return;
    onSave(ticket.id, { status });
  }

  function handleFieldSave() {
    if (!ticket || !form) return;
    onSave(ticket.id, form);
    setEditing(false);
  }

  if (!open || !ticket || !form) return null;

  const inputClass =
    "w-full bg-white border border-border rounded-lg py-2 px-3 text-sm text-text-primary placeholder:text-text-muted focus:border-brand-blue focus:outline-none transition-colors";
  const labelClass = "block text-xs text-text-muted mb-1";
  const priorityColor = priorityColors[ticket.priority];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-sm" onClick={onClose}>
      <div
        className="bg-white w-full sm:w-[420px] h-full shadow-modal flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-border shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3 min-w-0">
              <Avatar name={ticket.name} size="sm" />
              <div className="min-w-0">
                <div className="text-sm text-text-primary truncate">{ticket.subject}</div>
                <div className="text-xs text-text-muted truncate">{ticket.name} · {ticket.company}</div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {!editing && (
                <button
                  onClick={() => setSearchOpen((v) => { if (v) setSearchQuery(""); return !v; })}
                  aria-label="Search chat"
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${searchOpen ? "bg-brand-tint text-brand-blue" : "text-text-muted hover:bg-surface-alt"}`}
                >
                  <Search size={15} />
                </button>
              )}
              <button
                onClick={() => setEditing((v) => !v)}
                aria-label="Edit ticket"
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${editing ? "bg-brand-tint text-brand-blue" : "text-text-muted hover:bg-surface-alt"}`}
              >
                <Pencil size={15} />
              </button>
              <button
                onClick={async () => { if (await confirmDialog({ title: "Delete this ticket?", message: "This can't be undone.", confirmLabel: "Delete", tone: "danger" })) { onDelete(ticket.id); onClose(); } }}
                aria-label="Delete ticket"
                className="w-8 h-8 rounded-full flex items-center justify-center text-text-muted hover:text-danger hover:bg-surface-alt transition-colors"
              >
                <Trash2 size={15} />
              </button>
              <button
                onClick={onClose}
                aria-label="Close"
                className="w-8 h-8 rounded-full flex items-center justify-center text-text-muted hover:bg-surface-alt transition-colors"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          <Select
            className="mt-3 bg-white border border-border rounded-full py-1.5 px-3 text-xs text-text-primary focus:border-brand-blue focus:outline-none transition-colors"
            value={ticket.status}
            onChange={(e) => handleStatusChange(e.target.value as TicketStatus)}
          >
            {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>

          {searchOpen && !editing && (
            <div className="relative mt-3">
              <Search size={14} className="absolute left-3 top-1/2 z-10 -translate-y-1/2 pointer-events-none text-text-secondary" />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search this chat..."
                className="w-full bg-white border border-border rounded-full py-2 pl-9 pr-3 text-sm text-text-primary placeholder:text-text-muted focus:border-brand-blue focus:outline-none transition-colors"
              />
            </div>
          )}
        </div>

        {editing ? (
          /* Edit-fields view */
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            <div>
              <label className={labelClass}>Subject</label>
              <input className={inputClass} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
            </div>
            <div>
              <label className={labelClass}>Contact name</label>
              <input className={inputClass} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <label className={labelClass}>Company</label>
              <input className={inputClass} value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
            </div>
            <div>
              <label className={labelClass}>Email</label>
              <input className={inputClass} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <label className={labelClass}>Phone</label>
              <input className={inputClass} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div>
              <label className={labelClass}>Category</label>
              <Select className={inputClass} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as TicketCategory })}>
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </div>
            <div>
              <label className={labelClass}>Priority</label>
              <Select className={inputClass} value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as TicketPriority })}>
                {priorities.map((p) => <option key={p} value={p}>{p}</option>)}
              </Select>
            </div>
            <div>
              <label className={labelClass}>Assigned to</label>
              <Select className={inputClass} value={form.assigned} onChange={(e) => setForm({ ...form, assigned: e.target.value })}>
                {assignees.map((s) => <option key={s} value={s}>{s}</option>)}
              </Select>
            </div>
            <div>
              <label className={labelClass}>Last contact</label>
              <DatePicker className={inputClass} value={form.lastContact} onChange={(e) => setForm({ ...form, lastContact: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setEditing(false)}>Cancel</Button>
              <Button icon={Check} onClick={handleFieldSave}>Save</Button>
            </div>
          </div>
        ) : (
          <>
            {/* Chat feed */}
            <div className="relative flex-1 min-h-0">
              <ChatBackdrop />
            <div ref={listRef} className="absolute inset-0 overflow-y-auto px-4 py-4 space-y-4">
              <div className="flex items-center justify-center gap-2 text-xs text-text-muted">
                <span className="px-2 py-1 rounded-full" style={pillStyle(priorityColor)}>
                  {ticket.priority}
                </span>
                <span>·</span>
                <span>{ticket.category}</span>
              </div>
              {grouped.length === 0 ? (
                <div className="text-center text-text-muted text-sm py-10">
                  {searchQuery.trim() ? "No messages match your search" : "No activity yet — start the conversation"}
                </div>
              ) : (
                grouped.map(([label, msgs]) => (
                  <div key={label}>
                    <div className="text-center mb-3"><span className="inline-block px-2.5 py-0.5 rounded-full bg-white/70 text-[11px] text-text-secondary">{label}</span></div>
                    <div className="space-y-3">
                      {msgs.map((m) => (
                        <div key={m.id} className="group flex items-start gap-2">
                          <Avatar name={m.fullName} size="xs" />
                          <div className="flex-1 min-w-0">
                          <div className="flex items-baseline gap-2">
                            <span className="text-xs text-text-primary">{m.fullName}</span>
                            <span className="text-[10px] text-text-muted">{timeLabel(m.createdAt)}</span>
                            {m.edited && !m.deleted && (
                              <span className="text-[10px] text-text-muted italic">(edited)</span>
                            )}
                            {m.isForwarded && !m.deleted && (
                              <span className="text-[10px] text-text-muted italic flex items-center gap-0.5">
                                <Forward size={10} /> Forwarded
                              </span>
                            )}
                            {!m.deleted && (
                              <div ref={menuOpenId === m.id ? menuRef : undefined} className="relative ml-auto">
                                <button
                                  onClick={() => setMenuOpenId((id) => (id === m.id ? null : m.id))}
                                  aria-label="Message options"
                                  className={`w-6 h-6 rounded-full flex items-center justify-center text-text-muted hover:bg-surface-alt transition-opacity ${
                                    menuOpenId === m.id ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                                  }`}
                                >
                                  <MoreVertical size={14} />
                                </button>
                                {menuOpenId === m.id && (
                                  <div className="absolute right-0 top-full mt-1 w-40 bg-white rounded-xl shadow-dropdown border border-border overflow-hidden z-10 text-left">
                                    <button
                                      onClick={() => { setReplyingTo(m); setMenuOpenId(null); requestAnimationFrame(() => composerRef.current?.focus()); }}
                                      className="w-full flex items-center gap-2 px-3 py-2 text-sm text-text-primary hover:bg-surface-alt transition-colors"
                                    >
                                      <Reply size={14} /> Reply
                                    </button>
                                    {m.text && (
                                      <button
                                        onClick={() => { navigator.clipboard.writeText(m.text); toast.success("Copied"); setMenuOpenId(null); }}
                                        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-text-primary hover:bg-surface-alt transition-colors"
                                      >
                                        <Copy size={14} /> Copy
                                      </button>
                                    )}
                                    <button
                                      onClick={() => { setForwardingMsg(m); setMenuOpenId(null); }}
                                      className="w-full flex items-center gap-2 px-3 py-2 text-sm text-text-primary hover:bg-surface-alt transition-colors"
                                    >
                                      <Forward size={14} /> Forward
                                    </button>
                                    {m.userId === myId && (
                                      <button
                                        onClick={() => { setEditingMsgId(m.id); setEditText(m.text); setMenuOpenId(null); }}
                                        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-text-primary hover:bg-surface-alt transition-colors"
                                      >
                                        <Pencil size={14} /> Edit
                                      </button>
                                    )}
                                    {m.userId === myId && (
                                      <button
                                        onClick={async () => { setMenuOpenId(null); if (await confirmDialog({ title: "Delete this message?", confirmLabel: "Delete", tone: "danger" })) deleteMutation.mutate(m.id); }}
                                        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-danger hover:bg-surface-alt transition-colors"
                                      >
                                        <Trash2 size={14} /> Delete
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>

                          {m.deleted ? (
                            <div className="mt-1 text-sm text-text-muted italic bg-surface-alt rounded-xl px-3 py-2 inline-block">
                              This message was deleted
                            </div>
                          ) : (
                            <>
                              {m.replyToId && (
                                <div className="mt-1 mb-1 border-l-2 border-brand-blue bg-surface-alt rounded px-2 py-1 max-w-full">
                                  <div className="text-[10px] text-brand-blue">{m.replyToFullName ?? "Unknown"}</div>
                                  <div className="text-xs text-text-muted truncate">{m.replyToDeleted ? <span className="italic">This message was deleted</span> : m.replyToText || "Attachment"}</div>
                                </div>
                              )}
                              {editingMsgId === m.id ? (
                                <div className="mt-1 flex flex-col gap-1.5 max-w-full">
                                  <textarea
                                    autoFocus
                                    className="w-full bg-white border border-brand-blue rounded-lg py-1.5 px-2.5 text-sm text-text-primary focus:outline-none resize-none"
                                    rows={2}
                                    value={editText}
                                    onChange={(e) => setEditText(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter" && !e.shiftKey) {
                                        e.preventDefault();
                                        if (editText.trim() || m.attachments.length > 0) {
                                          editMutation.mutate({ messageId: m.id, text: editText.trim() });
                                        }
                                      } else if (e.key === "Escape") {
                                        setEditingMsgId(null);
                                      }
                                    }}
                                  />
                                  <div className="flex items-center gap-2">
                                    <button
                                      onClick={() => editMutation.mutate({ messageId: m.id, text: editText.trim() })}
                                      disabled={(!editText.trim() && m.attachments.length === 0) || editMutation.isPending}
                                      className="text-xs text-white bg-brand-blue rounded-full px-3 py-1 disabled:opacity-40"
                                    >
                                      Save
                                    </button>
                                    <button
                                      onClick={() => setEditingMsgId(null)}
                                      className="text-xs text-text-muted hover:text-text-primary"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                m.text && (
                                  <div className="mt-1 text-sm text-text-primary bg-surface-alt rounded-xl px-3 py-2 inline-block max-w-full whitespace-pre-wrap break-words">
                                    {highlight(m.text, searchQuery)}
                                  </div>
                                )
                              )}
                              {m.attachments.length > 0 && (
                                <AttachmentList attachments={m.attachments} onPreviewImage={(images, index) => setPreview({ images, index })} />
                              )}
                            </>
                          )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
            </div>

            {/* Composer */}
            <div className="border-t border-border p-3 shrink-0 relative">
              {mentionQuery !== null && mentionMatches.length > 0 && (
                <div className="absolute bottom-full left-3 mb-1 w-56 bg-white rounded-xl shadow-dropdown border border-border overflow-hidden">
                  {mentionMatches.map((u) => (
                    <button
                      key={u.id}
                      onMouseDown={(e) => e.preventDefault()} /* keep focus in the message box */
                      onClick={() => insertMention(u.fullName)}
                      className="w-full flex items-center gap-2 px-3 py-2 text-sm text-text-primary hover:bg-surface-alt transition-colors"
                    >
                      <Avatar name={u.fullName} size="xs" />
                      {u.fullName}
                    </button>
                  ))}
                </div>
              )}

              {replyingTo && (
                <div className="flex items-center gap-2 mb-2 bg-surface-alt border-l-2 border-brand-blue rounded px-2 py-1.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] text-brand-blue">Replying to {replyingTo.fullName}</div>
                    <div className="text-xs text-text-muted truncate">{replyingTo.text || "Attachment"}</div>
                  </div>
                  <button onClick={() => setReplyingTo(null)} aria-label="Cancel reply" className="text-text-muted hover:text-danger shrink-0">
                    <X size={14} />
                  </button>
                </div>
              )}

              <PendingAttachments pending={files.pending} uploading={files.uploading} onRemove={files.remove} />

              <div className="flex items-end gap-2">
                <input ref={fileRef} type="file" multiple className="hidden" onChange={handleFilePick} />
                <button
                  onClick={() => fileRef.current?.click()}
                  aria-label="Attach file"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-text-muted hover:bg-surface-alt shrink-0 transition-colors disabled:opacity-40"
                >
                  <Paperclip size={16} />
                </button>
                <textarea
                  ref={composerRef}
                  className="flex-1 bg-white border border-border rounded-lg py-2 px-3 text-sm text-text-primary placeholder:text-text-muted focus:border-brand-blue focus:outline-none transition-colors resize-none"
                  placeholder="Message... use @ to mention"
                  rows={1}
                  value={text}
                  onChange={(e) => handleTextChange(e.target.value)}
                  onPaste={handlePaste}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                />
                <button
                  onClick={handleSend}
                  disabled={(!text.trim() && files.pending.length === 0) || files.busy}
                  className="w-9 h-9 rounded-full bg-brand-blue flex items-center justify-center text-white shrink-0 disabled:opacity-40"
                  aria-label="Send"
                >
                  <Send size={15} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {forwardingMsg && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm" onClick={(e) => { e.stopPropagation(); setForwardingMsg(null); }}>
          <div className="bg-white w-[320px] max-h-[70vh] rounded-2xl shadow-modal flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="px-4 py-3 border-b border-border flex items-center justify-between shrink-0">
              <span className="text-sm text-text-primary">Forward to...</span>
              <button onClick={() => setForwardingMsg(null)} aria-label="Close" className="text-text-muted hover:bg-surface-alt w-7 h-7 rounded-full flex items-center justify-center">
                <X size={15} />
              </button>
            </div>
            <div className="overflow-y-auto p-2">
              {tickets.filter((t) => t.id !== ticket.id).length === 0 ? (
                <div className="text-center text-text-muted text-sm py-8">No other tickets to forward to</div>
              ) : (
                tickets
                  .filter((t) => t.id !== ticket.id)
                  .map((t) => (
                    <button
                      key={t.id}
                      onClick={() => forwardMutation.mutate({ targetTicketId: t.id, msg: forwardingMsg })}
                      disabled={forwardMutation.isPending}
                      className="w-full flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-surface-alt transition-colors text-left disabled:opacity-50"
                    >
                      <Avatar name={t.name} size="xs" />
                      <div className="min-w-0">
                        <div className="text-sm text-text-primary truncate">{t.subject}</div>
                        <div className="text-xs text-text-muted truncate">{t.name} · {t.company}</div>
                      </div>
                    </button>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {preview && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-6" onClick={(e) => { e.stopPropagation(); setPreview(null); }}>
          <button
            onClick={() => setPreview(null)}
            aria-label="Close preview"
            className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
          >
            <X size={18} />
          </button>

          {preview.images.length > 1 && (
            <div className="absolute top-4 left-4 text-white text-sm bg-white/10 rounded-full px-3 py-1">
              {preview.index + 1} / {preview.images.length}
            </div>
          )}

          {preview.images.length > 1 && (
            <button
              onClick={(e) => { e.stopPropagation(); setPreview((p) => (p ? { ...p, index: (p.index - 1 + p.images.length) % p.images.length } : p)); }}
              aria-label="Previous image"
              className="absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
            >
              <ChevronLeft size={22} />
            </button>
          )}

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={preview.images[preview.index].url}
            alt={preview.images[preview.index].name}
            className="max-w-[420px] max-h-[65vh] w-auto h-auto rounded-lg object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />

          {preview.images.length > 1 && (
            <button
              onClick={(e) => { e.stopPropagation(); setPreview((p) => (p ? { ...p, index: (p.index + 1) % p.images.length } : p)); }}
              aria-label="Next image"
              className="absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
            >
              <ChevronRight size={22} />
            </button>
          )}

          {preview.images.length > 1 && (
            <div
              className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 max-w-[90vw] overflow-x-auto px-2"
              onClick={(e) => e.stopPropagation()}
            >
              {preview.images.map((img, i) => (
                <button
                  key={i}
                  onClick={() => setPreview((p) => (p ? { ...p, index: i } : p))}
                  className={`shrink-0 w-14 h-14 rounded-lg overflow-hidden border-2 transition-colors ${
                    i === preview.index ? "border-white" : "border-transparent opacity-60 hover:opacity-100"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.url} alt={img.name} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
