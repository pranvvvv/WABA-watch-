"use client";
import { useEffect } from "react";
/**
 * Bends what is behind a piece of glass at its rim, the way a real edge does. Only Chromium can run an
 * SVG filter on a backdrop, so everywhere else [data-lens] keeps the plain frosted glass from the CSS.
 */
export function Lenses() {
  useEffect(() => {
    if (!("userAgentData" in navigator) || matchMedia("(prefers-reduced-transparency: reduce)").matches) return;
    const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"); svg.setAttribute("width", "0"); svg.setAttribute("height", "0"); svg.setAttribute("aria-hidden", "true"); svg.style.position = "absolute"; document.body.append(svg);
    const draw = (el: HTMLElement, id: string) => {
      const w = el.offsetWidth, h = el.offsetHeight; if (!w || !h) return;
      const r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, h / 2, w / 2), rim = Math.min(18, h / 2.4), c = document.createElement("canvas"); c.width = w; c.height = h;
      const g = c.getContext("2d")!, im = g.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const px = x + 0.5 - w / 2, py = y + 0.5 - h / 2, qx = Math.abs(px) - (w / 2 - r), qy = Math.abs(py) - (h / 2 - r);
        const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)), d = r - out - Math.min(Math.max(qx, qy), 0) * 1;
        let nx = 0, ny = 0; if (qx > 0 && qy > 0) { nx = qx / out; ny = qy / out; } else if (qx > qy) nx = 1; else ny = 1;
        const m = d < rim ? (1 - Math.max(0, d) / rim) ** 2.2 : 0, i = (y * w + x) * 4;
        im.data[i] = 128 - 127 * nx * Math.sign(px) * m; im.data[i + 1] = 128 - 127 * ny * Math.sign(py) * m; im.data[i + 2] = 128; im.data[i + 3] = 255;
      }
      g.putImageData(im, 0, 0);
      document.getElementById(id)?.remove(); const f = document.createElementNS(NS, "filter"); f.id = id;
      for (const [k, v] of Object.entries({ x: 0, y: 0, width: w, height: h, filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" })) f.setAttribute(k, String(v));
      const add = (n: string, a: Record<string, string | number>) => { const e = document.createElementNS(NS, n); for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v)); f.append(e); };
      add("feGaussianBlur", { in: "SourceGraphic", stdDeviation: el.dataset.lens || 7, result: "soft" });
      add("feImage", { href: c.toDataURL(), x: 0, y: 0, width: w, height: h, result: "map" });
      add("feDisplacementMap", { in: "soft", in2: "map", scale: 56, xChannelSelector: "R", yChannelSelector: "G", result: "bent" });
      add("feColorMatrix", { in: "bent", type: "saturate", values: 1.5 });
      svg.append(f); el.style.backdropFilter = `url(#${id})`;
    };
    const all = [...document.querySelectorAll<HTMLElement>("[data-lens]")], ro = new ResizeObserver((es) => es.forEach((e) => { const el = e.target as HTMLElement; draw(el, `lens-${all.indexOf(el)}`); }));
    all.forEach((el) => ro.observe(el));
    return () => { ro.disconnect(); svg.remove(); all.forEach((el) => { el.style.backdropFilter = ""; }); };
  }, []);
  return null;
}
