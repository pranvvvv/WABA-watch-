"use client";
import { Button } from "@/components/button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <EmptyState headingLevel={1} title="This page didn't load" description="Monitoring keeps running in the background. Try loading the page again." actions={<Button label="Try again" variant="primary" onClick={reset} />} />;
}
