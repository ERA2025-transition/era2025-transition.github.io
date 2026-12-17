import { createHmac, timingSafeEqual } from "node:crypto";
import { brevo, env, json } from "./_lib/guides.mjs";

/**
 * Free mini guide sign-up (Three Extraordinary Winter Escapes).
 * Guide delivery and marketing consent are separate choices:
 *  Templates must carry the Brevo tag "optin" to be used by the DOI API.
 *  - everyone confirms by double opt-in and joins list 17 (mini guide delivery only);
 *  - only people who tick the optional box also join list 15 (52 Weekends emails)
 *    and get WEEKENDS_EMAILS = true.
 * After confirming, Brevo sends people to GET /api/miniguide, which emails the
 * guide (template 45) and opens the download page.
 */
const LIST_DELIVERY = 17;
const LIST_WEEKENDS = 15;
const TPL_DOI_WITH_LIST = 47;
const TPL_DOI_GUIDE_ONLY = 46;
const TPL_DELIVERY = 45;
const EMAIL_RE = /^[^@\s]{1,64}@[^@\s]{1,255}\.[^@\s]{2,}$/;

const sig = (email, w) =>
  createHmac("sha256", env("GUIDE_LINK_SECRET") ?? "").update(`mini:${email}:${w}`).digest("base64url");
const same = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};
const clean = (v, n = 120) => String(v ?? "").replace(/[^\w .:@/+-]/g, "").slice(0, n);

export async function POST(request) {
  if (!env("BREVO_GUIDES_API_KEY") || !env("GUIDE_LINK_SECRET")) return json({ error: "Sign-up is not switched on yet." }, 503);
  let b;
  try { b = await request.json(); } catch { return json({ error: "Please try again." }, 400); }
  if (b.website) return json({ ok: true }); // honeypot
  const email = String(b.email ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return json({ error: "Please enter a valid email address." }, 400);
  if (b.guide !== true) return json({ error: "Please tick the box to receive the free guide." }, 400);
  const w = b.weekends === true ? 1 : 0;
  const origin = new URL(request.url).origin;
  const redirect = `${origin}/api/miniguide?e=${encodeURIComponent(email)}&w=${w}&s=${sig(email, w)}`;
  const attributes = { WEEKENDS_EMAILS: w === 1, LEAD_DAY: new Date().toISOString().slice(0, 10) };
  for (const k of ["SOURCE", "CAMPAIGN", "UTM_SOURCE", "UTM_MEDIUM", "UTM_CAMPAIGN", "UTM_CONTENT"]) {
    const v = clean(b[k.toLowerCase()]);
    if (v) attributes[k] = v;
  }
  try {
    await brevo("/contacts/doubleOptinConfirmation", {
      email,
      includeListIds: w ? [LIST_DELIVERY, LIST_WEEKENDS] : [LIST_DELIVERY],
      templateId: w ? TPL_DOI_WITH_LIST : TPL_DOI_GUIDE_ONLY,
      redirectionUrl: redirect,
      attributes,
    });
  } catch (e) {
    console.error("miniguide signup", e);
    return json({ error: "Something went wrong. Please try again in a minute." }, 502);
  }
  return json({ ok: true });
}

export async function GET(request) {
  const url = new URL(request.url);
  const email = (url.searchParams.get("e") ?? "").trim().toLowerCase();
  const w = url.searchParams.get("w") === "1" ? 1 : 0;
  const s = url.searchParams.get("s") ?? "";
  const page = new URL("/free/winter-escapes/?confirmed=miniguide", url);
  if (!EMAIL_RE.test(email) || !env("GUIDE_LINK_SECRET") || !same(s, sig(email, w))) {
    return Response.redirect(new URL("/winter-escapes/", url).toString(), 302);
  }
  try {
    await brevo("/smtp/email", { to: [{ email }], templateId: TPL_DELIVERY, params: { WEEKENDS: w === 1 } });
  } catch (e) {
    console.error("miniguide delivery", e); // the download page still works
  }
  return Response.redirect(page.toString(), 302);
}
