/** The few line icons the pages use, on a 24 grid with one stroke width. */
const P = {
  ban: "M5.6 5.6l12.8 12.8M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z",
  off: "M12 3v9M6.6 6.6a8 8 0 1 0 10.8 0",
  chat: "M4 5h16v11H9l-5 4z",
  mute: "M4 5h16v11H9l-5 4zM9 8.5l6 4M15 8.5l-6 4",
  phone: "M8 2.5h8a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 20V4A1.5 1.5 0 0 1 8 2.5zM10.5 18.5h3",
  template: "M4 4h16v6H4zM4 14h9M4 18h6M17 14v6M14 17h6",
  tag: "M3 12V4h8l10 10-8 7zM7.5 8.5h.01",
  gauge: "M4 17a8.5 8.5 0 1 1 16 0M12 15l4-5",
  drop: "M3 6l6 6 4-4 8 9M21 11v6h-6",
  pause: "M8 5v14M16 5v14",
  key: "M14.5 9.5a4.5 4.5 0 1 0-4.200 4.5L12 15.700h2.5v2.5H17V21h4v-3.5l-6.700-6.700c.1-.4.2-.8.2-1.300zM8.5 8h.01",
  plug: "M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.5 2",
  eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
  lock: "M6 11h12v9H6zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11",
  check: "M5 12.5l4.5 4.5L19 7.5",
  cross: "M6 6l12 12M18 6L6 18",
  pen: "M4 20l1-5L16 4l4 4L9 19zM14 6l4 4",
  sign: "M3 17c3-7 5-10 6.5-9S7 17 9.5 16s3-5 4.5-5 0 4 2 4 2.5-1.5 5-1.5M3 21h18",
  app: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.5 13.5v6M13.5 16.5h6",
  arrow: "M5 12h14M13 6l6 6-6 6",
} as const;
export type IconName = keyof typeof P;
export const Icon = ({ name, size = 20 }: { name: IconName; size?: number }) => <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[name]} /></svg>;
