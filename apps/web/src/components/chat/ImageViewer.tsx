import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, X } from "lucide-react";
import { cn } from "../../lib/utils";

export interface ImageViewerItem {
  id: string;
  /** Ảnh gốc; nếu thiếu thì dùng `thumb`. */
  url?: string;
  thumb?: string;
  title?: string;
  senderName?: string;
  at: number;
}

interface ImageViewerProps {
  items: ImageViewerItem[];
  /** Vị trí ảnh đang mở trong `items`. */
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  /** Mở ảnh ở tab mới (nếu trình duyệt chặn tải trực tiếp). */
  downloadName?: (item: ImageViewerItem) => string;
}

/**
 * Trình xem ảnh toàn màn hình theo đúng trải nghiệm Zalo: nền tối, ảnh lớn ở giữa,
 * chuyển ảnh bằng mũi tên hai bên hoặc phím ←/→, dải ảnh thu nhỏ phía dưới,
 * bấm vào ảnh để phóng to và Ctrl/Cmd + cuộn để thu phóng tự do.
 */
export function ImageViewer({ items, index, onIndexChange, onClose, downloadName }: ImageViewerProps) {
  const current = items[index];
  const [zoom, setZoom] = useState(1);
  const [broken, setBroken] = useState(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const stripRef = useRef<HTMLDivElement | null>(null);

  const go = useCallback((delta: number) => {
    if (items.length < 2) return;
    const next = (index + delta + items.length) % items.length;
    setZoom(1);
    setBroken(false);
    onIndexChange(next);
  }, [index, items.length, onIndexChange]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      else if (event.key === "ArrowLeft") go(-1);
      else if (event.key === "ArrowRight") go(1);
      else if (event.key === "0") setZoom(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, onClose]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, []);

  useEffect(() => {
    setZoom(1);
    setBroken(false);
    const strip = stripRef.current;
    const active = strip?.querySelector<HTMLElement>(`[data-thumb="${index}"]`);
    active?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [index]);

  if (!current) return null;

  const source = current.url || current.thumb || "";
  const label = current.senderName || "Ảnh";

  return (
    <div className="zv-root" role="dialog" aria-modal="true" aria-label="Xem ảnh">
      <div className="zv-backdrop" onClick={onClose} />

      {/* Thanh trên cùng */}
      <div className="zv-top">
        <button className="zv-icon-btn" onClick={onClose} title="Đóng (Esc)" aria-label="Đóng">
          <X size={20} />
        </button>
        <div className="zv-caption">
          <p className="zv-caption-name">{label}</p>
          <p className="zv-caption-time">
            {new Date(current.at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
            {current.title ? ` · ${current.title}` : ""}
          </p>
        </div>
        <div className="zv-actions">
          <span className="zv-counter">{index + 1}/{items.length}</span>
          {source && (
            <a
              className="zv-icon-btn"
              href={source}
              download={downloadName?.(current) || current.title || "zalo-anh.jpg"}
              title="Tải ảnh xuống"
            >
              <Download size={18} />
            </a>
          )}
        </div>
      </div>

      {/* Ảnh chính */}
      <div
        className="zv-stage"
        onClick={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
        onWheel={(event) => {
          if (!event.ctrlKey && !event.metaKey) return;
          event.preventDefault();
          setZoom((value) => Math.min(4, Math.max(0.5, value + (event.deltaY < 0 ? 0.15 : -0.15))));
        }}
        onTouchStart={(event) => {
          const touch = event.touches[0];
          touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
        }}
        onTouchEnd={(event) => {
          const start = touchStart.current;
          const touch = event.changedTouches[0];
          touchStart.current = null;
          if (!start || !touch) return;
          const dx = touch.clientX - start.x;
          const dy = touch.clientY - start.y;
          if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
        }}
      >
        {items.length > 1 && (
          <button className="zv-nav is-prev" onClick={() => go(-1)} title="Ảnh trước (←)" aria-label="Ảnh trước">
            <ChevronLeft size={26} />
          </button>
        )}

        {broken || !source ? (
          <div className="zv-broken">Không tải được ảnh này</div>
        ) : (
          <img
            key={current.id}
            src={source}
            alt={current.title || "Ảnh trong hội thoại"}
            referrerPolicy="no-referrer"
            className={cn("zv-image", zoom > 1 && "is-zoomed")}
            style={{ transform: `scale(${zoom})` }}
            onClick={() => setZoom((value) => (value > 1 ? 1 : 2))}
            onError={() => setBroken(true)}
            draggable={false}
          />
        )}

        {items.length > 1 && (
          <button className="zv-nav is-next" onClick={() => go(1)} title="Ảnh sau (→)" aria-label="Ảnh sau">
            <ChevronRight size={26} />
          </button>
        )}
      </div>

      {/* Dải ảnh thu nhỏ */}
      {items.length > 1 && (
        <div className="zv-strip" ref={stripRef}>
          {items.map((item, i) => (
            <button
              key={item.id}
              data-thumb={i}
              className={cn("zv-thumb", i === index && "is-active")}
              onClick={() => onIndexChange(i)}
              title={item.title || `Ảnh ${i + 1}`}
            >
              <img src={item.thumb || item.url} alt="" referrerPolicy="no-referrer" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
