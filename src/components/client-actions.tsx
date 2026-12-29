"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Switch } from "@astryxdesign/core/Switch";
import { Dialog } from "@astryxdesign/core/Dialog";
import { Banner } from "@astryxdesign/core/Banner";
import { api, type Problem } from "@/lib/client-api";

export function Important({ id, name, value }: { id: string; name: string; value: boolean }) {
  const [on, setOn] = useState(value);
  return <Switch label={`${name} is important`} isLabelHidden value={on} onChange={async (v) => { setOn(v); const x = await api(`/api/templates/${id}`, "PATCH", { important: v }); if (x.problem) setOn(!v); }} />;
}
/** A delete button that says what goes and asks once. */
export function ConfirmDelete({ label, title, body, path, to }: { label: string; title: string; body: string; path: string; to: string }) {
  const r = useRouter(); const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false); const [p, setP] = useState<Problem | null>(null);
  return <><Button label={label} variant="ghost" onClick={() => setOpen(true)} />
    <Dialog isOpen={open} onOpenChange={setOpen} padding={5} aria-label={title}><div className="stack">
      <h2 style={{ fontSize: 20 }}>{title}</h2><p>{body}</p>{p && <Banner status="error" title={p.message} description={p.fix} />}
      <div className="row-btns"><Button label={label} variant="destructive" isLoading={busy} onClick={async () => { setBusy(true); const x = await api(path, "DELETE"); setBusy(false); if (x.problem) setP(x.problem); else { r.push(to); r.refresh(); } }} /><Button label="Keep it" onClick={() => setOpen(false)} /></div>
    </div></Dialog></>;
}
export const DeleteClient = ({ id, name }: { id: string; name: string }) => <ConfirmDelete label="Delete client" title={`Delete ${name}?`} path={`/api/clients/${id}`} to="/clients"
  body="Monitoring stops now. The stored token and secret, all numbers and the whole history are erased. This can't be undone. The client's own WhatsApp messaging is not affected." />;
