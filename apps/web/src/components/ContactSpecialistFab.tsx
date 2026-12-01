import { useEffect, useRef, useState } from "react";
import { brand } from "../content/site-content";

const LINE_URL = "https://lin.ee/nu9d1Pe";

export function ContactSpecialistFab() {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ sx: number; sy: number; ox: number; oy: number; moved: boolean; active: boolean } | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open || !buttonRef.current || !panelRef.current) return;
    const button = buttonRef.current;
    const panel = panelRef.current;
    const rect = button.getBoundingClientRect();
    const width = panel.offsetWidth;
    const height = panel.offsetHeight;
    let top = rect.top - height - 10;
    if (top < 8) top = rect.bottom + 10;
    const left = Math.min(Math.max(8, rect.right - width), window.innerWidth - width - 8);
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
    panel.style.right = "auto";
    panel.style.bottom = "auto";
  }, [open]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="mf-fab"
        aria-label="聯絡專員"
        aria-expanded={open}
        onPointerDown={(event) => {
          const button = buttonRef.current;
          if (!button) return;
          const rect = button.getBoundingClientRect();
          drag.current = { sx: event.clientX, sy: event.clientY, ox: rect.left, oy: rect.top, moved: false, active: true };
          button.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          const state = drag.current;
          const button = buttonRef.current;
          if (!state?.active || !button) return;
          const dx = event.clientX - state.sx;
          const dy = event.clientY - state.sy;
          if (!state.moved && Math.abs(dx) + Math.abs(dy) < 6) return;
          state.moved = true;
          button.style.right = "auto";
          button.style.bottom = "auto";
          button.style.left = `${Math.min(Math.max(0, state.ox + dx), window.innerWidth - button.offsetWidth)}px`;
          button.style.top = `${Math.min(Math.max(0, state.oy + dy), window.innerHeight - button.offsetHeight)}px`;
        }}
        onPointerUp={() => {
          const state = drag.current;
          drag.current = null;
          if (!state?.moved) setOpen((value) => !value);
        }}
      >
        <svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#fff" d="M12 2C6.5 2 2 5.6 2 10c0 3.9 3.5 7.2 8.2 7.9.3.1.7.2.8.5l.1.9c0 .3-.2 1 .9.6s5.7-3.4 7.8-5.8C21.2 12.6 22 11.4 22 10c0-4.4-4.5-8-10-8z" />
          <text x="12" y="12.2" textAnchor="middle" fontSize="5.5" fontWeight="700" fill="#06c755" fontFamily="sans-serif">LINE</text>
        </svg>
        <span>聯絡專員</span>
      </button>
      {open ? (
        <div ref={panelRef} className="mf-fab-panel" role="dialog" aria-label="聯絡專員">
          <button type="button" className="mf-fab-close" aria-label="關閉" onClick={() => setOpen(false)}>✕</button>
          <b>聯絡專員</b>
          <p>立即加入官方 LINE，取得 Halal 驗證資訊。</p>
          <p className="mf-fab-meta">{brand.contactPhone}／{brand.contactPhoneAlt}</p>
          <p className="mf-fab-meta">{brand.contactEmail}</p>
          <img src="/home/line-qr.webp" alt="官方 LINE QR Code" />
          <a className="mf-home-btn primary" href={LINE_URL} target="_blank" rel="noopener noreferrer">開啟官方 LINE</a>
        </div>
      ) : null}
    </>
  );
}
