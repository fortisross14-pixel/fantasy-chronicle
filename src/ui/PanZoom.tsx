import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from './Icon';

/** Drag to pan, pinch or wheel to zoom. Content has a fixed pixel size. */
export function PanZoom({ w, h, fx, fy, children }: { w: number; h: number; fx: number; fy: number; children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const st = useRef({ x: 0, y: 0, k: 0, moved: 0 });
  const zoom = useRef<(f: number) => void>(() => {});

  useEffect(() => {
    const o = outer.current!, el = inner.current!;
    const s = st.current;
    const ptrs = new Map<number, { x: number; y: number }>();
    let pinch = 0;
    const apply = () => {
      const cover = Math.max(o.clientWidth / w, o.clientHeight / h);
      const minK = Math.min(o.clientWidth / w, o.clientHeight / h);
      s.k = Math.max(minK, Math.min(cover * 3, s.k || cover));
      const sx = o.clientWidth - w * s.k, sy = o.clientHeight - h * s.k;
      s.x = sx >= 0 ? sx / 2 : Math.min(0, Math.max(sx, s.x));
      s.y = sy >= 0 ? sy / 2 : Math.min(0, Math.max(sy, s.y));
      el.style.transform = `translate(${s.x}px, ${s.y}px) scale(${s.k})`;
    };
    const zoomAt = (cx: number, cy: number, f: number) => {
      const r = o.getBoundingClientRect();
      const px = cx - r.left, py = cy - r.top;
      const k0 = s.k;
      s.k *= f;
      apply();
      const kk = s.k / k0;
      s.x = px - (px - s.x) * kk;
      s.y = py - (py - s.y) * kk;
      apply();
    };
    zoom.current = (f) => { const r = o.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, f); };
    s.k = 0;
    apply();
    s.x = o.clientWidth / 2 - fx * s.k;
    s.y = o.clientHeight / 2 - fy * s.k;
    apply();
    const down = (e: PointerEvent) => { ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptrs.size === 1) s.moved = 0; pinch = 0; };
    const move = (e: PointerEvent) => {
      const p = ptrs.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      s.moved += Math.abs(dx) + Math.abs(dy);
      if (ptrs.size === 1) { if (s.moved > 8) { s.x += dx; s.y += dy; apply(); } }
      else if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch > 0) zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d / pinch);
        pinch = d;
      }
    };
    const up = (e: PointerEvent) => { ptrs.delete(e.pointerId); pinch = 0; };
    const wheel = (e: WheelEvent) => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015)); };
    const click = (e: MouseEvent) => { if (s.moved > 12) { e.stopPropagation(); e.preventDefault(); } };
    o.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    o.addEventListener('wheel', wheel, { passive: false });
    o.addEventListener('click', click, true);
    const ro = new ResizeObserver(apply);
    ro.observe(o);
    return () => {
      o.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      o.removeEventListener('wheel', wheel);
      o.removeEventListener('click', click, true);
      ro.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, h]);

  return (
    <div ref={outer} className="panzoom">
      <div ref={inner} className="panzoom-inner" style={{ width: w, height: h }}>{children}</div>
      <div className="b-cam" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
        <button aria-label="Zoom in" onClick={() => zoom.current(1.3)}><Icon n="plus" size={18} /></button>
        <button aria-label="Zoom out" onClick={() => zoom.current(1 / 1.3)}><Icon n="minus" size={18} /></button>
      </div>
    </div>
  );
}
