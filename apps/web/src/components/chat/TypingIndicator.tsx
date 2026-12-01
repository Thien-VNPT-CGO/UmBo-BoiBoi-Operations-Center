import { useMemo } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "../../lib/utils";

interface TypingIndicatorProps {
  /** Danh sách ID người đang gõ (trừ chính mình). */
  typingUserIds: string[];
  /** Map id -> tên hiển thị. */
  userNames: Record<string, string>;
  currentUserId: string;
}

export function TypingIndicator({ typingUserIds, userNames, currentUserId }: TypingIndicatorProps) {
  const others = typingUserIds.filter((id) => id !== currentUserId);

  if (others.length === 0) return null;

  const label = useMemo(() => {
    const names = others.map((id) => userNames[id] || "Người dùng");
    if (names.length === 1) return `${names[0]} đang nhập tin…`;
    if (names.length === 2) return `${names[0]} và ${names[1]} đang nhập tin…`;
    return `${names.length} người đang nhập tin…`;
  }, [others, userNames]);

  return (
    <div className="flex items-start gap-2 max-w-[70%]">
      <div className="hidden flex-col items-start gap-1 animate-pulse sm:flex">
        <span className="h-3 w-12 rounded-full bg-surface-3"></span>
        <span className="h-3 w-8 rounded-full bg-surface-3"></span>
      </div>
      <div className="flex items-end gap-1 ml-2">
        <span className="h-2 w-2 rounded-full bg-brand animate-bounce" style={{ animationDelay: "0ms" }} />
        <span className="h-2 w-2 rounded-full bg-brand animate-bounce" style={{ animationDelay: "150ms" }} />
        <span className="h-2 w-2 rounded-full bg-brand animate-bounce" style={{ animationDelay: "300ms" }} />
      </div>
      <span className="ml-2 hidden text-[0.68rem] text-muted whitespace-nowrap sm:inline">{label}</span>
    </div>
  );
}
