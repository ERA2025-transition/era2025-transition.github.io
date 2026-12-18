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
const unsubSig = (email) =>
  createHmac("sha256", env("GUIDE_LINK_SECRET") ?? "").update(`mini-unsub:${email}`).digest("base64url");

/** Marketing opt-out: leave the 52 Weekends list and record the choice. */
async function unsubscribe(email) {
  const res = await fetch(`https://api.brevo.com/v3/contacts/${encodeURIComponent(email)}`, {
    method: "PUT",
    headers: { "api-key": env("BREVO_GUIDES_API_KEY") ?? "", "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ unlinkListIds: [LIST_WEEKENDS], attributes: { WEEKENDS_EMAILS: false } }),
  });
  if (!res.ok && res.status !== 204) throw new Error(`Brevo unsubscribe ${res.status}: ${await res.text().catch(() => "")}`);
}
const htmlPage = (title, body) =>
  new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title></head><body style="margin:0;background:#F4EEE6;font-family:Montserrat,Helvetica,Arial,sans-serif;color:#001626"><div style="max-width:560px;margin:60px auto;padding:32px;background:#fff;border:1px solid #E2D6C9;border-radius:18px"><h1 style="font-family:Georgia,serif;font-style:italic;font-weight:400;font-size:30px;margin:0 0 14px">${title}</h1>${body}<p style="margin:22px 0 0"><a href="/" style="color:#7A4A1C">Back to Travel Adventures by Eunice</a></p></div></body></html>`, { headers: { "content-type": "text/html; charset=utf-8" } });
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
  if (url.searchParams.has("unsub")) {
    if (!EMAIL_RE.test(email) || !env("GUIDE_LINK_SECRET") || !same(url.searchParams.get("unsub"), unsubSig(email))) {
      return htmlPage("This link isn&rsquo;t valid", `<p style="line-height:1.7">Please use the link in your email, or write to hello@adventureseunice.com and we&rsquo;ll remove you.</p>`);
    }
    try { await unsubscribe(email); } catch (e) {
      console.error("miniguide unsubscribe", e);
      return htmlPage("Something went wrong", `<p style="line-height:1.7">Please try again, or write to hello@adventureseunice.com and we&rsquo;ll remove you straight away.</p>`);
    }
    return htmlPage("You&rsquo;re unsubscribed", `<p style="line-height:1.7">You won&rsquo;t receive 52 Weekends emails from us any more. Your free guide link keeps working.</p>`);
  }
  const w = url.searchParams.get("w") === "1" ? 1 : 0;
  const s = url.searchParams.get("s") ?? "";
  const page = new URL(`/free/winter-escapes/?confirmed=miniguide&w=${w}`, url);
  if (!EMAIL_RE.test(email) || !env("GUIDE_LINK_SECRET") || !same(s, sig(email, w))) {
    return Response.redirect(new URL("/winter-escapes/", url).toString(), 302);
  }
  try {
    const unsub = `${url.origin}/api/miniguide?e=${encodeURIComponent(email)}&unsub=${unsubSig(email)}`;
    await brevo("/smtp/email", { to: [{ email }], templateId: TPL_DELIVERY, params: { WEEKENDS: w === 1, UNSUB: unsub } });
  } catch (e) {
    console.error("miniguide delivery", e); // the download page still works
  }
  return Response.redirect(page.toString(), 302);
}
