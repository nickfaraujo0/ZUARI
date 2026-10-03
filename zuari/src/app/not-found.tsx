import { Logo } from "@/components/ui";
import { NotFoundView } from "@/components/not-found-view";

export const metadata = { title: "Page not found" };

// Unknown URLs land here; "/" sends signed-in people to their own home and everyone else to login.
export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center bg-ivory">
      <Logo />
      <NotFoundView home="/" homeLabel="Go to ZUARI" compact />
    </div>
  );
}
