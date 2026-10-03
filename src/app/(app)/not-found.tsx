import { NotFoundView } from "@/components/not-found-view";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return <NotFoundView home="/dashboard" homeLabel="Back to Overview" back="/search" backLabel="Search ZUARI" />;
}
