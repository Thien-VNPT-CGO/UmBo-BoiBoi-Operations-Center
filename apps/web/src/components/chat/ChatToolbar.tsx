import { useCallback, useRef } from "react";
import { Image, Paperclip, Smile, Sticker } from "lucide-react";
import { cn } from "../../lib/utils";

interface ChatToolbarProps {
  disabled: boolean;
  onAddImage: (file: File) => void;
  onAddSticker: (stickerId: string) => void;
  onOpenEmoji: () => void;
  onOpenAttachment: () => void;
  emojiPickerOpen: boolean;
  onCloseEmoji: () => void;
  onEmojiSelect: (emoji: string) => void;
}

/**
 * Hàng công cụ đính kèm của ô soạn tin (kiểu Zalo):
 * cảm xúc · nhãn dán · ảnh · tệp — cùng một kiểu nút tròn, màu thống nhất.
 */
export function ChatToolbar({
  disabled,
  onAddImage,
  onAddSticker,
  onOpenEmoji,
  onOpenAttachment,
  emojiPickerOpen,
}: ChatToolbarProps) {
  const imageInputRef = useRef<HTMLInputElement>(null);

  const handleImageChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (!file.type.startsWith("image/")) return;
      onAddImage(file);
      e.target.value = "";
    },
    [onAddImage],
  );

  return (
    <div className="zw-toolbar">
      <button
        type="button"
        className={cn("zw-tool-btn", emojiPickerOpen && "is-active")}
        onClick={onOpenEmoji}
        disabled={disabled}
        aria-label="Chèn biểu tượng cảm xúc"
        title="Biểu tượng cảm xúc"
      >
        <Smile size={18} />
      </button>

      <button
        type="button"
        className="zw-tool-btn"
        onClick={() => onAddSticker("sticker-like")}
        disabled={disabled}
        aria-label="Gửi nhãn dán"
        title="Nhãn dán"
      >
        <Sticker size={18} />
      </button>

      <label
        className={cn("zw-tool-btn", disabled && "is-disabled")}
        title="Gửi ảnh từ máy"
        aria-label="Gửi ảnh"
      >
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          hidden
          disabled={disabled}
          onChange={handleImageChange}
        />
        <Image size={18} />
      </label>

      <button
        type="button"
        className="zw-tool-btn"
        onClick={onOpenAttachment}
        disabled={disabled}
        aria-label="Đính kèm tệp"
        title="Tệp đính kèm"
      >
        <Paperclip size={18} />
      </button>
    </div>
  );
}
