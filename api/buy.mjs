import { env, getProduct, linkFor } from "./_lib/guides.mjs";

/**
 * The only buy link we share: /api/buy?p=winter-guide&utm_source=...&utm_content=...
 * Redirects to the Stripe Payment Link and passes the campaign tags as
 * client_reference_id, so each sale can be traced to its post or email.
 * Until a product's link is set, people go back to the shop instead.
 */
export function GET(request) {
  const url = new URL(request.url);
  // Server-side release control: no checkout until SALES_OPEN is "true" in Vercel.
  // Set it only after Eunice approves the commercial launch.
  if (env("SALES_OPEN") !== "true") return Response.redirect(new URL("/#boutique", url), 302);
  const product = getProduct(url.searchParams.get("p") ?? "");
  const target = product && linkFor(product).url;
  if (!target) return Response.redirect(new URL("/#boutique", url), 302);
  const tag = ["utm_source", "utm_content"]
    .map((k) => url.searchParams.get(k) ?? "")
    .filter(Boolean)
    .join("__")
    .replace(/[^A-Za-z0-9_-]/g, "")
    .slice(0, 200);
  const dest = new URL(target);
  if (tag) dest.searchParams.set("client_reference_id", tag);
  return Response.redirect(dest.toString(), 302);
}
