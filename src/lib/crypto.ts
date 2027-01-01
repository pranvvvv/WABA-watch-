import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { serverKey } from "./config";

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const hmac = (key: string, data: string | Buffer) => createHmac("sha256", key).update(data).digest("hex");
export const serverHash = (data: string) => hmac(serverKey(), data);
export const randomToken = (bytes = 24) => randomBytes(bytes).toString("base64url");

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** JSON with sorted keys, so the same value always hashes the same. */
export function stableJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(",")}]`;
  if (v && typeof v === "object")
    return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stableJson((v as any)[k])}`).join(",")}}`;
  return JSON.stringify(v) ?? "null";
}

/** Removes anything that looks like a credential before text is stored or logged. */
export function redact(s: string): string {
  return s
    .replace(/\d{5,}\|[A-Za-z0-9_-]+/g, "[redacted]")
    .replace(/EAA[A-Za-z0-9]{8,}/g, "[redacted]")
    .replace(/(access_token|input_token|appsecret_proof|verify_token|client_secret|bot)([=:/]\s*"?)[^&\s"/]+/gi, "$1$2[redacted]")
    .replace(/\b\d{5,}:[\w-]{12,}/g, "[redacted]")
    .replace(/\bww[ar]?_[\w.-]{20,}/g, "[redacted]")
    .replace(/sha256=[a-f0-9]+/gi, "sha256=[redacted]");
}
