import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
export default function NotFound() {
  return <main id="main" className="wrap"><EmptyState headingLevel={1} title="We couldn't find that page" description="It may have been deleted, or the link is incomplete." actions={<Button label="Go to clients" variant="primary" href="/clients" />} /></main>;
}
