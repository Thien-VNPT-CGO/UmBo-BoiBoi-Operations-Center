import { useCallback, useRef, useState } from "react";
import { Image, Sticker, Smile, Paperclip, Plus, X } from "lucide-react";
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

export function ChatToolbar({
  disabled,
  onAddImage,
  onAddSticker,
  onOpenEmoji,
  onOpenAttachment,
  emojiPickerOpen,
  onCloseEmoji,
  onEmojiSelect,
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
    <div className="flex items-end gap-2">
      {/* Emoji picker (plov throughout toolbar) */}
      <div className="relative inline-block">
        <button
          onClick={onOpenEmoji}
          disabled={disabled}
          className={cn(
            "flex items-center justify-center h-8 w-8 rounded-lg text-[0.9rem] transition-colors",
            disabled ? "text-muted" : "text-ink hover:bg-surface-2 active:scale-95",
          )}
          aria-label="Chèn biểu tượng cảm xúc"
        >
          <Smile size={16} />
        </button>
      </div>

      {/* Sticker nhanh (ví dụ bộ sưu tập sticker đơn giản) */}
      <button
        onClick={() => onAddSticker("sticker-like")}
        disabled={disabled}
        className={cn(
          "flex items-center justify-center h-8 w-8 rounded-lg text-[0.9rem] transition-colors",
          disabled ? "text-muted" : "text-violet hover:bg-violet-soft active:scale-95",
        )}
        aria-label="Gửi nhãn dán"
        title="Nhãn dán"
      >
        <Sticker size={15} className="text-violet-deep" />
      </button>

      {/* Gửi ảnh từ máy */}
      <label className="relative inline-block cursor-pointer">
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          hidden
          disabled={disabled}
          onChange={handleImageChange}
        />
        <button
          onClick={() => !disabled && imageInputRef.current?.click()}
          disabled={disabled}
          className={cn(
            "flex items-center justify-center h-8 w-8 rounded-lg text-[0.9rem] transition-colors",
            disabled ? "text-muted" : "text-info hover:bg-info-soft active:scale-95",
          )}
          aria-label="Gửi ảnh"
          title="Hình ảnh"
        >
          <Image size={15} />
        </button>
      </label>

      {/* Đính kèm tệp khác */}
      <button
        onClick={onOpenAttachment}
        disabled={disabled}
        className={cn(
          "flex items-center justify-center h-8 w-8 rounded-lg text-[0.9rem] transition-colors",
          disabled ? "text-muted" : "text-ink hover:bg-surface-2 active:scale-95",
        )}
        aria-label="Đính kèm tệp"
        title="Tệp đính kèm"
      >
        <Paperclip size={14} />
      </button>

      {/* Nút đóng emoji picker khi đang mở */}
      {emojiPickerOpen && (
        <button onClick={onCloseEmoji} className="h-8 w-8 rounded-full text-danger hover:bg-danger/10">
          <X size={14} />
        </button>
      )}
    </div>
  );
}
