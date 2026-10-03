import { NotFoundView } from "@/components/not-found-view";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return <NotFoundView home="/site" homeLabel="Back to Home" back="/site/tasks" backLabel="My tasks" compact />;
}
