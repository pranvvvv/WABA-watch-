"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { TextArea } from "@astryxdesign/core/TextArea";
import { api, type Problem } from "@/lib/client-api";
import { Button } from "./button";
import { CopyValue } from "./connect";

export const PrintButton = () => <Button label="Print or save as PDF" onClick={() => window.print()} />;
export function ReportActions({ id, state, label, note, contact, email, approvedBy, link, canEdit }: { id: string; state: string; label: string; note: string; contact: string; email: string; approvedBy: string | null; link: string; canEdit: boolean }) {
  const r = useRouter(); const [text, setText] = useState(note), [busy, setBusy] = useState(""), [p, setP] = useState<Problem | null>(null), [ok, setOk] = useState("");
  const act = async (action: string, done: string) => {
    setBusy(action); setP(null); setOk("");
    if (action === "approve" || action === "save") { const s = await api(`/api/reports/${id}`, "PATCH", { note: text }); if (s.problem || action === "save") { setP(s.problem ?? null); setOk(s.problem ? "" : done); setBusy(""); r.refresh(); return; } }
    const x = await api(`/api/reports/${id}`, "POST", { action }); setP(x.problem ?? null); setOk(x.problem ? "" : done); setBusy(""); r.refresh();
  };
  return <section className="panel stack report-tools"><div className="row-btns"><strong>{label}</strong>{approvedBy && <span className="quiet small">Approved by {approvedBy}</span>}</div>
    {p && <Banner status="error" title={p.message} description={p.fix} />}{ok && <Banner status="success" title={ok} />}
    {state === "not_enough_data" ? <p className="quiet">This account was watched for less than 14 days that month, which is too short for a fair report. The next one will be complete.</p>
      : !canEdit ? null : state === "draft" ? <><TextArea label="A line from you (optional)" description="Shown at the top of the report." value={text} onChange={setText} rows={3} />
        <div className="row-btns"><Button variant="primary" label="Approve" isLoading={busy === "approve"} onClick={() => act("approve", "Approved. You can send it now.")} /><Button label="Save note" isLoading={busy === "save"} onClick={() => act("save", "Saved")} /></div></>
      : <><p className="quiet small">{state === "sent" ? `Emailed to ${email}.` : `${contact} gets an email with a link to this page at ${email}.`}</p>
        <div className="row-btns">{state === "approved" && <Button variant="primary" label={`Send to ${contact.split(" ")[0]}`} isLoading={busy === "send"} onClick={() => act("send", `Sent to ${email}`)} />}<PrintButton />{state === "approved" && <Button variant="ghost" label="Back to draft" isLoading={busy === "reopen"} onClick={() => act("reopen", "Back to draft")} />}</div>
        <CopyValue label="Link for the client" value={link} open /></>}</section>;
}
