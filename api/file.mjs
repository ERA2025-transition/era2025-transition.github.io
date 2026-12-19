import { FILES, checkFileToken, env, getProduct } from "./_lib/guides.mjs";

/**
 * Files live as release assets in a private GitHub repository
 * (ERA2025-transition/tae-paid-files, release v1). FILE_*_URL is the asset's API address,
 * https://api.github.com/repos/<owner>/<repo>/releases/assets/<id>, and FILE_SOURCE_TOKEN is a
 * fine-grained token with read-only Contents access to that one repository (entered by Eunice).
 * GitHub answers with a short-lived signed address, fetched without the token.
 * Any other address (as before) is fetched as is.
 */
async function fetchPrivateFile(url) {
  const token = env("FILE_SOURCE_TOKEN");
  if (!token || new URL(url).hostname !== "api.github.com") return fetch(url, { cache: "no-store" });
  const first = await fetch(url, {
    cache: "no-store",
    redirect: "manual",
    headers: {
      authorization: `Bearer ${token}`,
      accept: "application/octet-stream",
      "x-github-api-version": "2022-11-28",
      "user-agent": "adventureseunice-delivery",
    },
  });
  const next = first.status >= 300 && first.status < 400 ? first.headers.get("location") : null;
  if (!next) return first;
  return fetch(next, { cache: "no-store" });
}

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
  const upstream = await fetchPrivateFile(url);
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
