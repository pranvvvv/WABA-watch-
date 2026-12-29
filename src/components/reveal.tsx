"use client";
import { useEffect } from "react";
/**
 * Staggers the children of every [data-reveal] as it scrolls into view. The page is complete
 * without it: only blocks still below the fold are hidden, and only once this has loaded.
 */
export function Reveals() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { (e.target as HTMLElement).dataset.reveal = "in"; io.unobserve(e.target); } }), { rootMargin: "100000px 0px -12% 0px" /* anything already scrolled past counts as seen */ });
    const all = [...document.querySelectorAll<HTMLElement>("[data-reveal]")];
    for (const el of all) if (el.getBoundingClientRect().top > innerHeight) { el.dataset.reveal = "wait"; io.observe(el); }
    return () => { io.disconnect(); for (const el of all) el.dataset.reveal = ""; };
  }, []);
  return null;
}
