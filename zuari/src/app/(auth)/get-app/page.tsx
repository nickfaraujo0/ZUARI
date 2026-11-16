import Link from "next/link";
import { headers } from "next/headers";

export const metadata = { title: "Get the ZUARI Site app" };

/**
 * Public install page. Android: download the app file from this site (set ANDROID_APK_URL after each build).
 * iPhone: no store app; ZUARI Site installs from Safari to the home screen.
 */
export default async function GetAppPage() {
  const ua = (await headers()).get("user-agent") ?? "";
  const ios = /iPhone|iPad|iPod/i.test(ua), android = /Android/i.test(ua);
  const apk = process.env.ANDROID_APK_URL, version = process.env.ANDROID_APK_VERSION;
  const card = "rounded-xl border border-stone-200 bg-white p-5";
  const step = "mt-2 list-decimal space-y-1.5 pl-5 text-sm text-stone-700";
  return (
    <>
      <h1 className="font-serif text-4xl font-semibold text-river-deep">Get ZUARI Site</h1>
      <p className="mt-1 mb-6 text-sm text-muted">The phone app for site teams: log progress with photos, report issues, mark attendance. Works with no signal.</p>

      <div className="space-y-4">
        <section className={`${card} ${android ? "ring-2 ring-river" : ""}`}>
          <h2 className="font-semibold text-river-deep">Android</h2>
          {apk ? (
            <>
              <a href={apk} className="mt-3 inline-block rounded-lg bg-river px-4 py-2.5 text-sm font-semibold text-white">Download the app{version ? ` (v${version})` : ""}</a>
              <ol className={step}>
                <li>Open the downloaded file. If Android asks, allow installs from this source (Chrome or Files).</li>
                <li>Tap Install, then Open and sign in with the details your project manager gave you.</li>
                <li>Updates are not automatic: come back here for a newer file when your manager says so.</li>
              </ol>
            </>
          ) : <p className="mt-2 text-sm text-stone-600">The Android file has not been published yet. Meanwhile, use the browser version below.</p>}
        </section>

        <section className={`${card} ${ios ? "ring-2 ring-river" : ""}`}>
          <h2 className="font-semibold text-river-deep">iPhone and iPad</h2>
          <p className="mt-1 text-sm text-stone-600">ZUARI Site runs in Safari and installs to your home screen like an app.</p>
          <ol className={step}>
            <li>Open <b>{`${(await headers()).get("host") ?? "this site"}/site`}</b> in <b>Safari</b> (not Chrome or another browser).</li>
            <li>Tap the Share button, then <b>Add to Home Screen</b>, then Add.</li>
            <li>Open ZUARI from your home screen and sign in. Allow notifications and camera when asked.</li>
          </ol>
          <p className="mt-3 text-xs text-stone-500">Open it from the home-screen icon at least once a week: iPhones can clear saved data for sites that go unused, which would drop updates still waiting to upload.</p>
          <Link href="/site" className="mt-3 inline-block rounded-lg border border-river px-4 py-2 text-sm font-semibold text-river">Open ZUARI Site</Link>
        </section>

        <section className={card}>
          <h2 className="font-semibold text-river-deep">On a computer</h2>
          <p className="mt-1 text-sm text-stone-600">Directors, managers and accountants use the web dashboard. <Link href="/login" className="font-medium text-river underline underline-offset-4">Sign in</Link>.</p>
        </section>
      </div>
    </>
  );
}
