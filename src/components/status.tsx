import { STATUS_LABEL, type Status } from "@/lib/status";

/** Each state has its own shape as well as its own word, so colour is never the only clue. */
export function Mark({ status, size = 16 }: { status: Status; size?: number }) {
  const p = {
    critical: <path d="M8 1 15.5 15H.5z" fill="currentColor" />,
    warning: <path d="M8 .5 15.5 8 8 15.5.5 8z" fill="currentColor" />,
    unknown: <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2.6 2.5" />,
    setup: <rect x="1.75" y="1.75" width="12.5" height="12.5" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />,
    healthy: <circle cx="8" cy="8" r="7" fill="currentColor" />,
  }[status];
  return <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">{p}</svg>;
}
/** `live` adds a slow ring: it is still waiting for someone to answer. */
export function StatusTag({ status, label, live }: { status: Status; label?: string; live?: boolean }) {
  return <p key={status} className={`status s-${status}${live ? " is-live" : ""}`}><Mark status={status} /><span>{label ?? STATUS_LABEL[status]}</span></p>;
}
export function Tick({ state }: { state: "passed" | "failed" | "waiting" }) {
  return <svg width="20" height="20" viewBox="0 0 20 20" role="img" aria-label={{ passed: "Passed", failed: "Failed", waiting: "Waiting" }[state]}
    style={{ color: { passed: "var(--healthy)", failed: "var(--critical)", waiting: "var(--unknown)" }[state] }}>
    {state === "waiting" ? <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" />
      : <><circle cx="10" cy="10" r="9" fill="currentColor" /><path d={state === "passed" ? "m6 10.3 2.7 2.7L14 7.5" : "m7 7 6 6m0-6-6 6"} stroke="var(--color-background-surface)" strokeWidth="2" fill="none" strokeLinecap="round" pathLength={1} className="draw" /></>}
  </svg>;
}
