import { useCallback, useMemo, useState } from "react";
import { Smile, Plus } from "lucide-react";
import { cn } from "../../lib/utils";
import type { ZaloReaction } from "../../lib/types";
import { EmojiPicker } from "./EmojiPicker";

interface MessageReactionsProps {
  messageId: string;
  reactions: ZaloReaction[];
  currentUserId: string;
  currentUserName: string;
  onToggleReaction: (emoji: string) => void;
  selfCanReact?: boolean;
}

export function MessageReactions({
  messageId,
  reactions,
  currentUserId,
  currentUserName,
  onToggleReaction,
  selfCanReact = true,
}: MessageReactionsProps) {
  const [pickerOpen, setPickerOpen] = useState(false);

  // Gộp reactions theo emoji, ghi nhãn ai đã react.
  const grouped = useMemo(() => {
    const map = new Map<string, { emoji: string; users: { id: string; name: string }[]; me: boolean }>();
    for (const r of reactions) {
      const existing = map.get(r.emoji);
      if (existing) {
        existing.users.push({ id: r.userId, name: r.userName });
        if (r.userId === currentUserId) existing.me = true;
      } else {
        map.set(r.emoji, {
          emoji: r.emoji,
          users: [{ id: r.userId, name: r.userName }],
          me: r.userId === currentUserId,
        });
      }
    }
    return Array.from(map.values());
  }, [reactions, currentUserId]);

  const handleAdd = useCallback(
    (emoji: string) => {
      onToggleReaction(emoji);
      setPickerOpen(false);
    },
    [onToggleReaction],
  );

  const summary = grouped.map((g) => `${g.emoji} (${g.users.length})`).join(" · ");

  return (
    <div className="flex items-center gap-1 px-1">
      {grouped.map((g) => (
        <button
          key={g.emoji}
          onClick={() => {
            if (g.me) {
              // Bỏ reaction của chính mình
              onToggleReaction(g.emoji);
            } else {
              onToggleReaction(g.emoji);
            }
          }}
          className={cn(
            "flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.64rem] transition-colors border",
            g.me
              ? "bg-brand text-white border-brand/60 font-medium"
              : "bg-surface text-ink-2 border-line/60 hover:bg-surface-2",
          )}
        >
          <span>{g.emoji}</span>
          {g.users.length > 1 && (
            <span className="text-[0.58rem] font-medium">{g.users.length}</span>
          )}
          {!g.me && g.users.length > 0 && <span className="text-[0.52rem] text-muted">{g.users.map((u) => u.name).join(", ")}</span>}
        </button>
      ))}
      {selfCanReact && (
        <div className="relative inline-block">
          <button
            onClick={() => setPickerOpen((o) => !o)}
            className="flex items-center justify-center rounded-full p-0.5 text-xs text-muted hover:bg-surface-2 transition-colors"
            title="Thêm tác động"
            aria-label="Thêm tác động"
          >
            <Plus size={11} className="text-[0.7rem]" />
          </button>
          <EmojiPicker open={pickerOpen} onClose={() => setPickerOpen(false)} onSelect={handleAdd} />
        </div>
      )}
      {grouped.length > 0 && (
        <span className="text-[0.58rem] text-muted ml-1">{summary}</span>
      )}
    </div>
  );
}
