"use client";
import { useEffect, useRef } from "react";

/**
 * Every line is one client's number and the ticks are its messages. One line goes flat, turns red
 * and runs into the alert card. Plain WebGL, no library. Without WebGL the hero just has no lines;
 * with reduced motion it is a single still frame.
 */
const VERT = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";
const FRAG = `precision highp float;
uniform vec2 u_res; uniform float u_dpr, u_t, u_cy, u_gap, u_break, u_end, u_broke, u_calm, u_intro, u_top; uniform vec2 u_fade; uniform vec3 u_ptr, u_ink, u_accent, u_crit;
float hash(float n){return fract(sin(n*91.345+3.7)*47453.5453);}
float beat(float x,float i){
  float h=hash(i), P=260.+h*230., c=mod(x-(46.+hash(i+9.)*58.)*u_t+h*997.,P)-P*.5;
  return exp(-c*c/34.)-.42*exp(-(c-13.)*(c-13.)/60.)-.2*exp(-(c+12.)*(c+12.)/44.);
}
float line(float x,float i){
  float d=distance(vec2(x,u_cy+i*u_gap),u_ptr.xy);
  float amp=u_gap*.78*(.55+.45*hash(i+4.))*(1.+.9*u_ptr.z*exp(-d*d/22000.))*(1.-u_calm);
  if(i==0.) amp*=1.-u_broke*smoothstep(u_break-14.,u_break+6.,x);
  return amp*beat(x,i);
}
void main(){
  vec2 p=vec2(gl_FragCoord.x,u_res.y*u_dpr-gl_FragCoord.y)/u_dpr;
  float near=floor((p.y-u_cy)/u_gap+.5); vec4 o=vec4(0.);
  for(int k=-2;k<=2;k++){
    float i=near+float(k), y0=u_cy+i*u_gap; if(y0<u_top) continue;
    float h=line(p.x,i), s=(line(p.x+.75,i)-line(p.x-.75,i))/1.5;
    float d=abs(p.y-(y0-h))/sqrt(1.+s*s), lit=clamp(abs(h)/(u_gap*.3),0.,1.);
    vec3 col=mix(u_ink,u_accent,lit); float a=mix(.17,.95,lit), w=.55+.35*lit;
    if(i==0.){ float red=u_broke*step(u_break,p.x)*step(p.x,mix(u_break,u_end,u_broke)); col=mix(col,u_crit,red); a=mix(a,1.,red); w=mix(w,1.1,red); if(p.x>u_end) a=0.; }
    a*=(1.-smoothstep(w-.5,w+.6,d))*smoothstep(u_top,u_top+u_gap*1.5,y0);
    o=vec4(col*a,a)+o*(1.-a);
  }
  float m=smoothstep(u_fade.x,u_fade.y,p.x)*(1.-smoothstep(u_intro*1.25-.25,u_intro*1.25,p.x/u_res.x));
  gl_FragColor=o*m;
}`;

export function HeroField() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!, hero = cv.parentElement!, gl = cv.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "low-power" });
    if (!gl) return;
    const make = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const pr = gl.createProgram()!; gl.attachShader(pr, make(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, make(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { if (process.env.NODE_ENV !== "production") console.error(gl.getProgramInfoLog(pr)); return; }
    gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(pr, "a"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(pr, `u_${n}`), U = Object.fromEntries(["res", "dpr", "t", "cy", "gap", "break", "end", "broke", "calm", "intro", "top", "fade", "ptr", "ink", "accent", "crit"].map((n) => [n, u(n)]));
    const still = matchMedia("(prefers-reduced-motion: reduce)"), dark = matchMedia("(prefers-color-scheme: dark)");
    const ptr = { x: 0, y: 0, z: 0, to: 0 }; let raf = 0, seen = true, start = 0, height = 1;

    const paint = (name: string, css: string) => { const p = document.createElement("i"); p.style.color = css; hero.append(p); const [r, g, b] = getComputedStyle(p).color.match(/[\d.]+/g)!.map(Number); p.remove(); gl.uniform3f(U[name], r / 255, g / 255, b / 255); };
    const colours = () => { paint("ink", "var(--color-text-primary)"); paint("accent", "var(--accent)"); paint("crit", "var(--critical)"); };
    const layout = () => {
      const b = hero.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2), at = (q: string) => { const r = hero.querySelector(q)!.getBoundingClientRect(); return { l: r.left - b.left, r: r.right - b.left, t: r.top - b.top, b: r.bottom - b.top }; };
      height = b.height; cv.width = Math.round(b.width * dpr); cv.height = Math.round(b.height * dpr); gl.viewport(0, 0, cv.width, cv.height);
      const card = at(".hero-card"), say = at(".hero-say"), h1 = at("h1"), wide = card.l > say.r;
      gl.uniform2f(U.res, b.width, b.height); gl.uniform1f(U.dpr, dpr);
      gl.uniform1f(U.gap, wide ? 40 : 24); gl.uniform1f(U.top, wide ? h1.b + 4 : say.b + 14);
      gl.uniform1f(U.cy, wide ? card.t + 80 : (say.b + card.t) / 2 + 6);
      gl.uniform1f(U.break, wide ? card.l - 150 : b.width * 0.52); gl.uniform1f(U.end, wide ? card.l + 40 : b.width + 10);
      gl.uniform2f(U.fade, wide ? say.r - 60 : -2, wide ? say.r + 90 : -1);
    };
    const ease = (x: number) => { const c = Math.min(1, Math.max(0, x)); return 1 - (1 - c) ** 3; };
    const frame = (now: number) => {
      raf = 0; start ||= now; const s = still.matches ? 9 : (now - start) / 1000;
      ptr.z += (ptr.to - ptr.z) * 0.08;
      gl.uniform1f(U.t, s); gl.uniform1f(U.intro, ease(s / 1.3)); gl.uniform1f(U.broke, ease((s - 1.1) / 0.7));
      gl.uniform1f(U.calm, still.matches ? 0 : Math.min(1, Math.max(0, (scrollY - height * 0.12) / (height * 0.6)))); gl.uniform3f(U.ptr, ptr.x, ptr.y, ptr.z);
      gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!still.matches) go();
    };
    const go = () => { if (!raf && seen && !document.hidden) raf = requestAnimationFrame(frame); };
    const redo = () => { layout(); colours(); go(); };
    const move = (e: PointerEvent) => { if (e.pointerType !== "mouse") return; const b = hero.getBoundingClientRect(); ptr.x = e.clientX - b.left; ptr.y = e.clientY - b.top; ptr.to = 1; };
    const leave = () => { ptr.to = 0; };
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; go(); }); io.observe(hero);
    const ro = new ResizeObserver(redo); ro.observe(hero);
    const lost = (e: Event) => { e.preventDefault(); seen = false; cv.style.display = "none"; };
    hero.addEventListener("pointermove", move); hero.addEventListener("pointerleave", leave); document.addEventListener("visibilitychange", go); dark.addEventListener("change", redo); still.addEventListener("change", redo); cv.addEventListener("webglcontextlost", lost);
    redo();
    return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); hero.removeEventListener("pointermove", move); hero.removeEventListener("pointerleave", leave); document.removeEventListener("visibilitychange", go); dark.removeEventListener("change", redo); still.removeEventListener("change", redo); cv.removeEventListener("webglcontextlost", lost); };
  }, []);
  return <canvas ref={ref} className="hero-field" aria-hidden="true" />;
}
