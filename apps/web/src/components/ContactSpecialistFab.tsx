import { useRef } from "react";
import { useLocation, useNavigate } from "react-router";

const QR_HASH = "contact-line-qr";

export function ContactSpecialistFab() {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ sx: number; sy: number; ox: number; oy: number; moved: boolean; active: boolean } | null>(null);
  const navigate = useNavigate();
  const location = useLocation();

  function goToQr() {
    const target = document.getElementById(QR_HASH);
    if (location.pathname === "/" && target) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      if (location.hash !== `#${QR_HASH}`) {
        navigate(`/#${QR_HASH}`, { replace: true });
      }
      return;
    }
    navigate(`/#${QR_HASH}`);
  }

  return (
    <button
      ref={buttonRef}
      type="button"
      className="mf-fab"
      aria-label="聯絡專員，前往 LINE QR Code"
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
        if (!state?.moved) goToQr();
      }}
    >
      <svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#fff" d="M12 2C6.5 2 2 5.6 2 10c0 3.9 3.5 7.2 8.2 7.9.3.1.7.2.8.5l.1.9c0 .3-.2 1 .9.6s5.7-3.4 7.8-5.8C21.2 12.6 22 11.4 22 10c0-4.4-4.5-8-10-8z" />
        <text x="12" y="12.2" textAnchor="middle" fontSize="5.5" fontWeight="700" fill="#06c755" fontFamily="sans-serif">LINE</text>
      </svg>
      <span>聯絡專員</span>
    </button>
  );
}
