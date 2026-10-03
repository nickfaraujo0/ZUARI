"use client";
import { ErrorView } from "@/components/error-view";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorView reset={reset} home="/dashboard" homeLabel="Back to Overview" />;
}
