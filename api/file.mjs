import { FILES, checkFileToken, env, getProduct } from "./_lib/guides.mjs";

/** Streams a PDF from its private location for a valid 10-minute file token. */
export async function GET(request) {
  const q = new URL(request.url).searchParams;
  const slug = q.get("p") ?? "";
  const sid = q.get("s") ?? "";
  const key = q.get("f") ?? "";
  const product = getProduct(slug);
  if (!product || !product.files.includes(key) || !checkFileToken(slug, sid, key, q.get("ft"))) {
    return new Response("This download link has expired. Please go back to your download page.", { status: 403 });
  }
  const file = FILES[key];
  const url = env(file.env);
  if (!url) return new Response("This file isn't available yet. Please try again shortly.", { status: 503 });
  const upstream = await fetch(url, { cache: "no-store" });
  if (!upstream.ok || !upstream.body) {
    console.error("[file] upstream fetch failed", upstream.status);
    return new Response("The file couldn't be loaded. Please try again.", { status: 502 });
  }
  return new Response(upstream.body, {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${file.fileName}"`,
      "cache-control": "private, no-store",
    },
  });
}
