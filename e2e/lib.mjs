// Shared test helper. Pages under a loading.tsx stream their skeleton before a notFound() can set the HTTP status,
// so a not-found/forbidden PAGE answers 200 with the "can't find that page" view. Route handlers (api/*) still return a real 404.
export async function isNotFound(page, res) {
  if (res.status() === 404) return true;
  return page.getByText(/find that page/i).first().waitFor({ timeout: 5000 }).then(() => true, () => false);
}
