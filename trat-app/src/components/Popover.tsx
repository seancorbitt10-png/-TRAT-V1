import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';

/** A small window that opens under a button: the inbox, the calendar, the account menu. Escape or a press outside closes it. */
export function Popover({ anchor, label, width = 380, onClose, children, up = false }: { anchor: RefObject<HTMLElement | null>; label: string; width?: number; onClose: () => void; children: ReactNode; up?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number; max: number; width: number } | null>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useLayoutEffect(() => {
    const place = () => {
      const r = anchor.current?.getBoundingClientRect();
      if (!r) return;
      const w = Math.min(width, window.innerWidth - 24);
      const left = Math.max(12, Math.min(up ? r.left : r.right - w, window.innerWidth - w - 12));
      setPos(up ? { left, width: w, bottom: window.innerHeight - r.top + 10, max: r.top - 22 } : { left, width: w, top: r.bottom + 10, max: window.innerHeight - r.bottom - 22 });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [anchor, width, up]);

  // Only once it has its place: until then it is hidden, and a hidden window can't take the focus.
  const placed = !!pos;
  useEffect(() => { if (placed) box.current?.focus(); }, [placed]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close.current();
      anchor.current?.focus();
    };
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!box.current?.contains(t) && !anchor.current?.contains(t)) close.current();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
  }, [anchor]);

  return createPortal(
    <div ref={box} role="dialog" aria-label={label} tabIndex={-1} className="pop scroll-thin fixed z-50 flex flex-col overflow-y-auto p-5 !outline-none" style={{ left: pos?.left ?? 0, top: pos?.top, bottom: pos?.bottom, width: pos?.width ?? width, maxHeight: pos ? Math.max(220, pos.max) : undefined, visibility: pos ? undefined : 'hidden' }}>
      {children}
    </div>,
    document.body,
  );
}
