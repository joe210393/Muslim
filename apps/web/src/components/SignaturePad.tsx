import { useEffect, useRef, useState } from "react";
import { Button } from "./ui";

type Point = { x: number; y: number };

function isPrimaryPenOrTouch(event: PointerEvent) {
  if (event.isPrimary === false) return false;
  return event.pointerType === "touch" || event.pointerType === "pen" || event.pointerType === "mouse";
}

export function SignaturePad({
  onChange,
  height = 220,
  initialValue = null,
  ariaLabel = "簽名板，可用手指、觸控筆或滑鼠書寫",
  emptyHint = "請簽名。",
  filledHint = "已擷取簽名。",
  clearLabel = "清除重簽",
}: {
  onChange: (dataUrl: string | null) => void;
  height?: number;
  initialValue?: string | null;
  ariaLabel?: string;
  emptyHint?: string;
  filledHint?: string;
  clearLabel?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<Point | null>(null);
  const hasStrokeRef = useRef(Boolean(initialValue));
  const onChangeRef = useRef(onChange);
  const snapshotRef = useRef<string | null>(initialValue);
  const [hasStroke, setHasStroke] = useState(Boolean(initialValue));

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    const node = canvasRef.current;
    if (!node) return;
    const canvas: HTMLCanvasElement = node;

    function paintBlank(ctx: CanvasRenderingContext2D, cssWidth: number, cssHeight: number) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      canvas.width = Math.floor(cssWidth * ratio);
      canvas.height = Math.floor(cssHeight * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#102033";
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, cssWidth, cssHeight);
    }

    function layout(preserve: boolean) {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const cssWidth = Math.max(canvas.clientWidth || 320, 160);
      const cssHeight = height;
      const previous = preserve ? snapshotRef.current : null;
      paintBlank(ctx, cssWidth, cssHeight);
      if (previous) {
        const image = new Image();
        image.onload = () => {
          const scale = Math.min(cssWidth / Math.max(image.naturalWidth, 1), cssHeight / Math.max(image.naturalHeight, 1));
          const width = image.naturalWidth * scale;
          const height = image.naturalHeight * scale;
          ctx.drawImage(image, (cssWidth - width) / 2, (cssHeight - height) / 2, width, height);
        };
        image.src = previous;
      } else if (!preserve) {
        hasStrokeRef.current = false;
        snapshotRef.current = null;
        setHasStroke(false);
      }
    }

    layout(Boolean(initialValue));

    const observer = typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(() => {
          if (drawing.current) return;
          layout(hasStrokeRef.current);
        })
      : null;
    observer?.observe(canvas);

    function pointFromEvent(event: PointerEvent): Point {
      const rect = canvas.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    }

    function strokeTo(from: Point, to: Point) {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    }

    function markStroke() {
      if (hasStrokeRef.current) return;
      hasStrokeRef.current = true;
      setHasStroke(true);
    }

    function emit() {
      if (!hasStrokeRef.current) {
        snapshotRef.current = null;
        onChangeRef.current(null);
        return;
      }
      // 顯示用高 DPI；存檔縮成固定寬，避免 data URL 超過契約上限後讀回失敗。
      const cssWidth = Math.max(canvas.clientWidth || 320, 160);
      const exportWidth = Math.min(640, Math.round(cssWidth));
      const exportHeight = Math.max(1, Math.round((height * exportWidth) / cssWidth));
      let dataUrl = canvas.toDataURL("image/png");
      if (canvas.width > exportWidth || canvas.height > exportHeight) {
        const exportCanvas = document.createElement("canvas");
        exportCanvas.width = exportWidth;
        exportCanvas.height = exportHeight;
        const exportCtx = exportCanvas.getContext("2d");
        if (exportCtx) {
          exportCtx.fillStyle = "#ffffff";
          exportCtx.fillRect(0, 0, exportWidth, exportHeight);
          exportCtx.drawImage(canvas, 0, 0, exportWidth, exportHeight);
          dataUrl = exportCanvas.toDataURL("image/png");
        }
      }
      snapshotRef.current = dataUrl;
      onChangeRef.current(dataUrl);
    }

    const start = { current: null as Point | null };
    const moved = { current: false };

    function onPointerDown(event: PointerEvent) {
      if (!isPrimaryPenOrTouch(event)) return;
      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);
      drawing.current = true;
      moved.current = false;
      document.body.style.overflow = "hidden";
      const point = pointFromEvent(event);
      last.current = point;
      start.current = point;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.beginPath();
        ctx.fillStyle = "#102033";
        ctx.arc(point.x, point.y, 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#102033";
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
      }
    }

    function onPointerMove(event: PointerEvent) {
      if (!drawing.current || !last.current) return;
      if (!isPrimaryPenOrTouch(event)) return;
      event.preventDefault();
      const points = typeof event.getCoalescedEvents === "function" ? event.getCoalescedEvents() : [event];
      for (const item of points) {
        const next = pointFromEvent(item);
        strokeTo(last.current, next);
        last.current = next;
        const origin = start.current;
        if (origin && Math.hypot(next.x - origin.x, next.y - origin.y) >= 8) {
          moved.current = true;
          markStroke();
        }
      }
    }

    function endStroke(event: PointerEvent) {
      if (!drawing.current) return;
      event.preventDefault();
      drawing.current = false;
      last.current = null;
      start.current = null;
      document.body.style.overflow = "";
      try {
        canvas.releasePointerCapture(event.pointerId);
      } catch {
        /* already released */
      }
      if (!moved.current && !hasStrokeRef.current) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const ratio = Math.max(window.devicePixelRatio || 1, 1);
          const cssWidth = Math.max(canvas.clientWidth || 320, 160);
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, cssWidth, height);
          ctx.lineWidth = 3;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.strokeStyle = "#102033";
        }
        snapshotRef.current = null;
        onChangeRef.current(null);
        return;
      }
      if (moved.current) markStroke();
      emit();
    }

    function onClick(event: MouseEvent) {
      event.preventDefault();
      event.stopPropagation();
    }

    canvas.addEventListener("pointerdown", onPointerDown, { passive: false });
    canvas.addEventListener("pointermove", onPointerMove, { passive: false });
    canvas.addEventListener("pointerup", endStroke, { passive: false });
    canvas.addEventListener("pointercancel", endStroke, { passive: false });
    canvas.addEventListener("click", onClick);

    return () => {
      observer?.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", endStroke);
      canvas.removeEventListener("pointercancel", endStroke);
      canvas.removeEventListener("click", onClick);
    };
  }, [height, initialValue]);

  function clear() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const ratio = Math.max(window.devicePixelRatio || 1, 1);
    const cssWidth = canvas.clientWidth || 320;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, cssWidth, height);
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#102033";
    hasStrokeRef.current = false;
    snapshotRef.current = null;
    setHasStroke(false);
    last.current = null;
    onChangeRef.current(null);
  }

  return (
    <div className="space-y-2">
      <canvas
        ref={canvasRef}
        className="block w-full touch-none rounded-md border border-[var(--line)] bg-white"
        style={{ height, touchAction: "none", WebkitUserSelect: "none", userSelect: "none" }}
        role="img"
        aria-label={ariaLabel}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[var(--muted)]">
          {hasStroke ? filledHint : emptyHint}
        </p>
        <Button
          type="button"
          variant="ghost"
          onClick={(event) => {
            event.preventDefault();
            clear();
          }}
        >
          {clearLabel}
        </Button>
      </div>
    </div>
  );
}
