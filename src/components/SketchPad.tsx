"use client";

import { useEffect, useRef, useState } from "react";

const W = 1600;
const H = 1200;
const SIZES = [2, 6, 18];
const INKS = ["#1b1b19", "#74716a", "#8f2a2a", "#2f4a6b"];
/** The drawing surface: bone paper, so sketches read like ink on a page against the dark site. */
const SKETCH_PAPER = "#ece6d8";

/** Minimal pressure-aware sketch pad. The parent reads the drawing from `canvasRef`. */
export function SketchPad({ canvasRef, onDirty }: { canvasRef: React.RefObject<HTMLCanvasElement | null>; onDirty?: () => void }) {
  const [size, setSize] = useState(SIZES[1]);
  const [ink, setInk] = useState(INKS[0]);
  const [erase, setErase] = useState(false);
  const history = useRef<ImageData[]>([]);
  const last = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = SKETCH_PAPER;
    ctx.fillRect(0, 0, W, H);
  }, [canvasRef]);

  function point(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * W, y: ((e.clientY - rect.top) / rect.height) * H };
  }

  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    const ctx = e.currentTarget.getContext("2d");
    if (!ctx) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    history.current.push(ctx.getImageData(0, 0, W, H));
    if (history.current.length > 25) history.current.shift();
    last.current = point(e);
    move(e);
    onDirty?.();
  }

  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!last.current) return;
    const ctx = e.currentTarget.getContext("2d");
    if (!ctx) return;
    const p = point(e);
    const pressure = e.pointerType === "pen" ? Math.max(0.15, e.pressure) : 0.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = erase ? SKETCH_PAPER : ink;
    ctx.lineWidth = (erase ? size * 2.5 : size) * pressure * 2;
    ctx.beginPath();
    ctx.moveTo(last.current.x, last.current.y);
    ctx.lineTo(p.x + 0.01, p.y);
    ctx.stroke();
    last.current = p;
  }

  function up() {
    last.current = null;
  }

  function undo() {
    const ctx = canvasRef.current?.getContext("2d");
    const prev = history.current.pop();
    if (ctx && prev) ctx.putImageData(prev, 0, 0);
  }

  function clear() {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    history.current.push(ctx.getImageData(0, 0, W, H));
    ctx.fillStyle = SKETCH_PAPER;
    ctx.fillRect(0, 0, W, H);
  }

  return (
    <div className="space-y-2">
      <canvas
        ref={canvasRef}
        width={W}
        height={H}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        className="block aspect-[4/3] w-full cursor-crosshair touch-none border border-line bg-[#ece6d8]"
      />
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <div className="flex items-center gap-1">
          {SIZES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSize(s)}
              aria-label={`Brush ${s}`}
              className={`flex h-8 w-8 items-center justify-center border ${size === s ? "border-ink" : "border-line"}`}
            >
              <span className="rounded-full bg-ink" style={{ width: Math.min(s, 14) + 2, height: Math.min(s, 14) + 2 }} />
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          {INKS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setInk(c);
                setErase(false);
              }}
              aria-label={`Ink ${c}`}
              className={`h-8 w-8 border ${!erase && ink === c ? "border-ink" : "border-line"}`}
            >
              <span className="m-auto block h-4 w-4" style={{ background: c }} />
            </button>
          ))}
          <button
            type="button"
            onClick={() => setErase((v) => !v)}
            className={`h-8 border px-2 ${erase ? "border-ink" : "border-line"}`}
          >
            Eraser
          </button>
        </div>
        <div className="ml-auto flex gap-3">
          <button type="button" onClick={undo} className="link-quiet">
            Undo
          </button>
          <button type="button" onClick={clear} className="link-quiet">
            Clear
          </button>
        </div>
      </div>
    </div>
  );
}
