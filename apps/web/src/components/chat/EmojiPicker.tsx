import { useCallback, useMemo, useRef, useState } from "react";
import { X, Search, Smile, Clock } from "lucide-react";
import { cn } from "../../lib/utils";

/** Bộ emoji phổ biến theo nhóm, dùng để chọn nhanh khi trả lời tin nhắn. */
const EMOJI_GROUPS: Array<{ id: string; label: string; icon: string; emojis: string[] }> = [
  {
    id: "frequent",
    label: "Sử dụng gần đây",
    icon: "⭐",
    emojis: ["😊", "😂", "❤️", "👍", "😍", "😭", "😮", "😡", "👏", "🙏", "🔥", "💯"],
  },
  {
    id: "smileys",
    label: "Cảm xúc & khuôn mặt",
    icon: "𘁘",
    emojis: ["😀", "😃", "😄", "😁", "😆", "😅", "😂", "🤣", "😊", "😇", "🙂", "🙃", "😉", "😌", "😍", "🥰", "😘", "😗", "😙", "😚", "😋", "😛", "😜", "😝", "🤪", "🤨", "🧐", "🤓", "😎", "🤩", "🥳", "😏", "😒", "😞", "😔", "😟", "😕", "🙁", "😮", "😯", "😲", "😳", "😨", "😰", "😥", "😢", "😭", "😱", "😖", "😣", "😩", "😫", "🥺", "😢", "😤", "😠", "😡", "🤬", "😷", "🤒", "🤕", "🤢", "🤮", "🤧", "😴", "🤤", "😪", "😵", "🤯", "🤠", "🥳", "😈", "👿", "👹", "👺", "🤡", "💩", "👻", "💀", "☠️", "👽", "👾", "🤖", "🎃", "😺", "😸", "😹", "😻", "😼", "😽", "🙀", "😿", "😾"],
  },
  {
    id: "hearts",
    label: "Tình yêu & tim",
    icon: "❤️",
    emojis: ["❤️", "🧡", "💛", "💚", "💙", "💜", "🤎", "🖤", "🤍", "💔", "❤️‍🔥", "❤️‍🩹", "💕", "💞", "💓", "💗", "💖", "💘", "💝", "💟", "☮️", "✝️", "☪️", "🕉️", "✡️", "🔯", "♈", "♉", "♊", "♋", "♌", "♍", "♎", "♏", "♐", "♑", "♒", "♓", "🆔", "©️", "®️", "™️"],
  },
  {
    id: "gestures",
    label: "Tay & cử chỉ",
    icon: "👍",
    emojis: ["👍", "👎", "👌", "✌️", "🤞", "🤟", "🤘", "🤙", "👈", "👉", "👆", "👇", "☝️", "👋", "🤚", "🖐️", "✋", "🖖", "👏", "🙌", "👐", "🤲", "🤝", "🙏", "💪", "🦾", "🦵", "🦿", "🫁", "🫀", "🧠", "🫆", "🫀", "🫁", "💡", "🔦", "🕯️", "🪔", "🧱", "🪨", "🏜️", "🏝️", "🏞️", "🌋", "💧", "💦", "🌊", "🔥", "💥", "💫", "💨", "🌪️", "☁️", "🌈"],
  },
  {
    id: "objects",
    label: "Đồ vật & hoạt động",
    icon: "🎁",
    emojis: ["🎉", "🎊", "🎈", "🎂", "🍰", "🧁", "🍦", "🍩", "🍪", "🍫", "🍬", "🍭", "🍿", "🍩", "🍪", "🍫", "🍬", "🍭", "🍿", "🥨", "🧀", "🍞", "🥐", "🥖", "🥨", "🧀", "🥚", "🍳", "🥞", "🧈", "🥓", "🥩", "🍗", "🍖", "🌭", "🍔", "🍟", "🍕", "🥪", "🥙", "🌮", "🌯", "🥗", "🥘", "🍝", "🍜", "🍲", "🍛", "🍣", "🍱", "🥟", "🍤", "🍙", "🍚", "🍘", "🍜", "🍝", "🍿", "🥜", "🫘", "🍇", "🍈", "🍉", "🍊", "🍋", "🍌", "🍍", "🥭", "🍎", "🍏", "🍐", "🍑", "🍒", "🍓", "🫐", "🥝", "🍅", "🥥", "🥑", "🍆", "🥔", "🥕", "🌽", "🌶️", "🫑", "🥒", "🥬", "🥦", "🧄", "🧅", "🍄", "🥜", "🍯", "🥛", "🍼", "☕", "🫖", "🍵", "🍶", "🍾", "🍷", "🍸", "🍹", "🍺", "🍻", "🥂", "🥃", "🥤", "🧋", "🧃", "🧉", "🧊", "🥢", "🍽️", "🍴", "🥄", "🔪", "🏺", "🏆", "🥇", "🥈", "🥉", "🏅", "🎖️", "🏵️", "🎗️", "🎫", "🎟️", "🎭", "🎨", "🖼️", "🎬", "🎤", "🎧", "🎼", "🎹", "🥁", "🎷", "🎸", "🎻", "🪕", "🎺", "🪘", "📱", "📲", "💻", "⌨️", "🖥️", "🖨️", "🖱️", "🖲️", "🕹️", "🎮", "🕹️", "📷", "📸", "📹", "📼", "🔍", "🔎", "🕯️", "💡", "🔦", "🕯️", "🪔", "🧱", "🪨", "🏜️", "🏝️", "🏞️", "🌋", "💧", "💦", "🌊", "🔥", "💥", "💫", "💨", "🌪️", "☁️", "🌈"],
  },
  {
    id: "travel",
    label: "Du lịch & địa điểm",
    icon: "🚗",
    emojis: ["🚗", "🚕", "🚙", "🚌", "🚎", "🏎️", "🚓", "🚑", "🚒", "🚐", "🛻", "🚚", "🚛", "🚜", "🏍️", "🛵", "🛺", "🚲", "🛴", "🛹", "🛼", "🚏", "🚧", "⛽", "🚨", "🚥", "🚦", "🛑", "🚧", "⚓", "🛶", "🚤", "🛳️", "⛴️", "🚢", "✈️", "🛩️", "🛫", "🛬", "🪂", "💺", "🚁", "🚂", "🚊", "🚉", "🚝", "🚞", "🚆", "🚄", "🚅", "🚈", "🚇", "🚈", "🚉", "🚊", "🚝", "🚞", "🚆", "🚄", "🚅", "🚈", "🚇"],
  },
];

interface EmojiPickerProps {
  open: boolean;
  onClose: () => void;
  onSelect: (emoji: string) => void;
}

export function EmojiPicker({ open, onClose, onSelect }: EmojiPickerProps) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("frequent");
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [emojiSizes, setEmojiSizes] = useState<Record<string, { width: number; height: number }>>({});

  const groupItem = useMemo(() => EMOJI_GROUPS.find((g) => g.id === group), [group]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || group === "frequent") return groupItem?.emojis ?? [];
    return EMOJI_GROUPS.flatMap((g) => g.emojis).filter((e) => e.toLowerCase().includes(q));
  }, [query, group, groupItem]);

  const handleSelect = useCallback(
    (emoji: string) => {
      onSelect(emoji);
      onClose();
    },
    [onSelect, onClose],
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-2"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div
        className={cn(
          "relative z-10 w-full max-w-md max-h-[620px] rounded-2xl border border-line bg-white text-ink shadow-2xl flex flex-col",
          document.body.classList.contains("dark") ? "bg-surface text-white" : "",
        )}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-line/50">
          <h3 className="text-sm font-semibold text-ink">Chọn biểu tượng cảm xúc</h3>
          <button className="btn-ghost btn-icon shrink-0 text-muted hover:bg-surface-2" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="flex flex-1 overflow-hidden">
          {/* Danh mục */}
          <div className="flex-none border-r border-line/50 p-2 flex flex-col gap-1">
            {EMOJI_GROUPS.map((g) => (
              <button
                key={g.id}
                onClick={() => setGroup(g.id)}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors",
                  group === g.id
                    ? "bg-brand text-white font-medium"
                    : "text-muted hover:bg-surface-2",
                )}
              >
                <span>{g.icon}</span>
                <span className="truncate">{g.label}</span>
              </button>
            ))}
          </div>

          {/* Danh sách emoji */}
          <div className="flex-1 overflow-y-auto p-3 bg-surface/30">
            <div className="space-y-3">
              <div className="relative">
                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  className="input h-9 pl-8 text-xs"
                  placeholder="Tìm biểu tượng cảm xúc…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  autoFocus
                />
              </div>

              {filtered.length === 0 ? (
                <div className="text-center py-8 text-[0.72rem] text-muted">Không tìm thấy biểu tượng nào</div>
              ) : (
                <div className="grid grid-cols-8 gap-1.5" ref={scrollRef}>
                  {filtered.map((emoji) => (
                    <button
                      key={emoji}
                      onClick={() => handleSelect(emoji)}
                      className="h-10 w-10 rounded-lg text-[1.1rem] leading-none hover:bg-surface-2 hover:scale-110 transition-all active:scale-95"
                      title={emoji}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
