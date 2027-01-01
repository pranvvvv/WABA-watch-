import { STATUS_LABEL, type Status } from "@/lib/status";

/** Each state has its own shape and its own sign as well as its own word, so colour is never the only clue. */
export function Mark({ status, size = 18 }: { status: Status; size?: number }) {
  const sign = { stroke: "#fff", strokeWidth: 2.2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };
  const p = {
    critical: <><path d="M7.30 1.500h9.400l5.80 5.800v9.400l-5.80 5.800H7.300l-5.80-5.800V7.300z" fill="currentColor" strokeLinejoin="round" stroke="currentColor" strokeWidth="1" /><path d="M12 6.800v6M12 16.900v.1" {...sign} /></>,
    warning: <><path d="M12 2.80 22.20 20.500H1.800z" fill="currentColor" stroke="currentColor" strokeWidth="2.40" strokeLinejoin="round" /><path d="M12 9v5M12 17.600v.1" {...sign} /></>,
    unknown: <><circle cx="12" cy="12" r="11" fill="currentColor" /><path d="M9.20 9.400c.2-1.70 1.30-2.60 2.90-2.60 1.70 0 2.90 1 2.90 2.50 0 2-2.90 2.20-2.90 4.300M12.10 17.200v.1" {...sign} /></>,
    setup: <><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="3.50 3.35" /></>,
    paused: <><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M9.6 8.4v7.2M14.4 8.4v7.2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></>,
    healthy: <><circle cx="12" cy="12" r="11" fill="currentColor" /><path d="m7.30 12.40 3.20 3.20 6.20-6.90" {...sign} /></>,
  }[status];
  return <svg className={`mark s-${status}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">{p}</svg>;
}
/** `live` adds a slow pulse: it is still waiting for someone to answer. */
export function StatusTag({ status, label, live }: { status: Status; label?: string; live?: boolean }) {
  return <p key={status} className={`status${live ? " is-live" : ""}`}><Mark status={status} /><span>{label ?? STATUS_LABEL[status]}</span></p>;
}
export function Tick({ state }: { state: "passed" | "failed" | "waiting" }) {
  return <svg className={`mark s-${{ passed: "healthy", failed: "critical", waiting: "setup" }[state]}`} width="22" height="22" viewBox="0 0 24 24" role="img" aria-label={{ passed: "Passed", failed: "Failed", waiting: "Waiting" }[state]}>
    {state === "waiting" ? <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="3.50 3.35" />
      : <><circle cx="12" cy="12" r="11" fill="currentColor" /><path d={state === "passed" ? "m7.30 12.40 3.20 3.20 6.20-6.90" : "m8.50 8.50 7 7m0-7-7 7"} stroke="#fff" strokeWidth="2.20" fill="none" strokeLinecap="round" strokeLinejoin="round" pathLength={1} className="draw" /></>}
  </svg>;
}
