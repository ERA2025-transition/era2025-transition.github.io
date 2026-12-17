import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Digital products sold through Stripe Managed Payments (merchant of record: Link, LLC).
 * Seller: Rosado Agency LLC, trading as Travel Adventures by Eunice.
 *
 * Environment variables (Vercel > adventureseunice > Settings > Environment Variables),
 * entered by Eunice only:
 *   STRIPE_SECRET_KEY       restricted key: Checkout Sessions read + write (write is only used
 *                           to record download and cancellation dates on the order)
 *   STRIPE_WEBHOOK_SECRET   signing secret of the webhook endpoint (whsec_...)
 *   GUIDE_LINK_SECRET       long random string used to sign download links
 *   BREVO_GUIDES_API_KEY    API key of the Brevo account info@rosadoagency.com
 *   BREVO_BUYERS_LIST_ID    Brevo list for 52 Weekends buyers (order messages only)
 *   FILE_VOL1_URL, FILE_PLANNER_URL      private file locations of the PDFs
 *   <PRODUCT>_LINK_ID, <PRODUCT>_LINK_URL Stripe Payment Link id (plink_...) and URL,
 *                                         for WINTER_GUIDE, WINTER_PLANNER, WINTER_BUNDLE
 * A product with no LINK_URL cannot be bought: /api/buy sends people back to the shop.
 */

export const FILES = {
  vol1: { env: "FILE_VOL1_URL", fileName: "A-Season-of-Wonder-52-Weekends-Volume-I.pdf", label: "A Season of Wonder: the guide (32 pages)" },
  planner: { env: "FILE_PLANNER_URL", fileName: "The-Winter-Escape-Planner-2027.pdf", label: "The Winter Escape Planner (12 pages)" },
};

export const PRODUCTS = [
  {
    slug: "winter-guide",
    env: "WINTER_GUIDE",
    title: "52 Weekends Volume I: A Season of Wonder",
    shortTitle: "A Season of Wonder",
    noun: "guide",
    plural: false,
    files: ["vol1"],
    subject: "Your guide is ready: A Season of Wonder",
    heading: "Your winter starts here.",
    extra: "",
  },
  {
    slug: "winter-planner",
    env: "WINTER_PLANNER",
    title: "The Winter Escape Planner 2027",
    shortTitle: "The Winter Escape Planner",
    noun: "planner",
    plural: false,
    files: ["planner"],
    subject: "Your planner is ready: The Winter Escape Planner",
    heading: "Your planner is ready.",
    extra:
      "It&rsquo;s fillable: open it in a free PDF reader such as Adobe Acrobat Reader to type straight into the pages, or print it and write by hand.",
  },
  {
    slug: "winter-bundle",
    env: "WINTER_BUNDLE",
    title: "A Season of Wonder and The Winter Escape Planner",
    shortTitle: "A Season of Wonder and The Winter Escape Planner",
    noun: "guide and planner",
    plural: true,
    files: ["vol1", "planner"],
    subject: "Your guide and planner are ready",
    heading: "Your winter starts here.",
    extra:
      "Your download page has both files: the 32-page guide and the 12-page planner. The planner is fillable in a free PDF reader such as Adobe Acrobat Reader, or you can print it.",
  },
];

export const SUPPORT_EMAIL = "hello@adventureseunice.com";
export const SENDER = { name: "Travel Adventures by Eunice", email: "marketing@rosadomgmtsolutions.com" };
export const REPLY_TO = { name: "Travel Adventures by Eunice", email: SUPPORT_EMAIL };
export const RECORDS_EMAIL = () => env("RECORDS_EMAIL") ?? SUPPORT_EMAIL;
export const TERMS_URL = "https://adventureseunice.com/terms-of-sale/";
export const WITHDRAWAL_DAYS = 14;
export const WAIVER_TEXT =
  "I want immediate access to my purchase, and I understand that I lose my 14-day right to cancel once the download starts.";

export const env = (k) => process.env[k]?.trim() || undefined;
export const getProduct = (slug) => PRODUCTS.find((p) => p.slug === slug);
export const linkFor = (p) => ({ id: env(`${p.env}_LINK_ID`), url: env(`${p.env}_LINK_URL`) });
export const productForPaymentLink = (id) => (id ? PRODUCTS.find((p) => linkFor(p).id === id) : undefined);
export const siteUrl = () => env("SITE_URL") ?? "https://adventureseunice.com";

/* ---------- signed links ---------- */
const sign = (payload) => {
  const secret = env("GUIDE_LINK_SECRET");
  if (!secret) throw new Error("GUIDE_LINK_SECRET is not set");
  return createHmac("sha256", secret).update(payload).digest("base64url");
};
const safeEqual = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};
export const downloadToken = (slug, sid) => sign(`dl:${slug}:${sid}`);
export const checkDownloadToken = (slug, sid, t) => !!t && safeEqual(downloadToken(slug, sid), t);
export function fileToken(slug, sid, fileKey) {
  const exp = Math.floor(Date.now() / 1000) + 600;
  return `${exp}.${sign(`file:${slug}:${sid}:${fileKey}:${exp}`)}`;
}
export function checkFileToken(slug, sid, fileKey, ft) {
  const [expStr, sig] = String(ft || "").split(".");
  const exp = Number(expStr);
  if (!exp || !sig || exp < Date.now() / 1000) return false;
  return safeEqual(sign(`file:${slug}:${sid}:${fileKey}:${exp}`), sig);
}
export const downloadUrl = (slug, sid) =>
  `${siteUrl()}/download/?p=${encodeURIComponent(slug)}&s=${encodeURIComponent(sid)}&t=${downloadToken(slug, sid)}`;

/* ---------- Stripe ---------- */
const stripeKey = () => env("STRIPE_SECRET_KEY");
const SESSION_RE = /^cs_(test|live)_[A-Za-z0-9]+$/;

/** Returns the Checkout Session only if it is complete and paid. */
export async function getPaidSession(id) {
  const key = stripeKey();
  if (!key || !SESSION_RE.test(String(id))) return null;
  const res = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${key}` },
    cache: "no-store",
  });
  if (!res.ok) return null;
  const s = await res.json();
  if (s.status !== "complete" || s.payment_status !== "paid") return null;
  const email = s.customer_details?.email ?? s.customer_email;
  if (!email) return null;
  return {
    id: s.id,
    email,
    name: s.customer_details?.name ?? "",
    paymentLink: s.payment_link ?? null,
    created: s.created,
    metadata: s.metadata ?? {},
  };
}

/** Records a date on the order (downloaded_at, cancelled_at, delivered_at). */
export async function markSession(id, fields) {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(fields)) body.set(`metadata[${k}]`, v);
  const res = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(id)}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${stripeKey()}`, "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) throw new Error(`Stripe update ${res.status}: ${await res.text().catch(() => "")}`);
}

export const withinWithdrawal = (session) => Date.now() / 1000 - session.created < WITHDRAWAL_DAYS * 86400;

export function verifyStripeSignature(rawBody, header) {
  const secret = env("STRIPE_WEBHOOK_SECRET");
  if (!secret || !header) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=")));
  const ts = Number(parts.t);
  if (!ts || Math.abs(Date.now() / 1000 - ts) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${ts}.${rawBody}`).digest("hex");
  return header
    .split(",")
    .filter((p) => p.startsWith("v1="))
    .some((p) => safeEqual(p.slice(3), expected));
}

/** Loads and checks an order from the download-page parameters. */
export async function loadOrder(q) {
  if (!env("GUIDE_LINK_SECRET") || !env("STRIPE_SECRET_KEY")) {
    return { error: "Downloads aren't switched on yet. Please try again shortly.", status: 503 };
  }
  const product = getProduct(q.p);
  if (!product || !checkDownloadToken(q.p, q.s, q.t)) return { error: "This download link isn't valid.", status: 403 };
  const session = await getPaidSession(q.s);
  if (!session || productForPaymentLink(session.paymentLink)?.slug !== product.slug) {
    return { error: "We couldn't find a paid order for this link.", status: 403 };
  }
  return { product, session };
}

/* ---------- Brevo ---------- */
export async function brevo(path, body) {
  const key = env("BREVO_GUIDES_API_KEY");
  if (!key) throw new Error("BREVO_GUIDES_API_KEY is not set");
  const res = await fetch(`https://api.brevo.com/v3${path}`, {
    method: "POST",
    headers: { "api-key": key, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok && res.status !== 204) throw new Error(`Brevo ${path} ${res.status}: ${await res.text().catch(() => "")}`);
}

export const esc = (s) =>
  String(s).replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]);

export const ref = (sid) => String(sid).slice(-12);
export const when = (d = new Date()) => d.toUTCString();

/* ---------- email design (matches the 52 Weekends launch-list emails) ---------- */
const C = { navy: "#001626", ivory: "#F4EEE6", cream: "#E2D6C9", copper: "#A96D30", ctext: "#7A4A1C", ink: "#2C3A47", muted: "#4A5663" };
export const P = `margin:0 0 16px;font-size:15px;line-height:1.7;color:${C.ink}`;
export const quote = (t) =>
  `<p style="margin:0 0 18px;padding:14px 18px;background:${C.ivory};border-left:3px solid ${C.copper};border-radius:8px;font-size:15px;line-height:1.6;color:${C.navy}">&ldquo;${esc(t)}&rdquo;</p>`;
export const button = (href, label) =>
  `<p style="margin:26px 0 28px"><a href="${href}" style="background:${C.navy};color:${C.ivory};padding:15px 30px;border-radius:999px;text-decoration:none;font-weight:600;font-size:15px;display:inline-block">${label}</a></p>`;
export const signoff = (line) =>
  `${line ? `<p style="margin:22px 0 6px;font-family:'Crimson Text',Georgia,serif;font-style:italic;font-size:20px;color:${C.ctext}">${line}</p>` : ""}<p style="${P}">Eunice</p>`;

export function emailShell(preheader, heading, inner) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:0;background:${C.ivory}">
<div style="display:none;max-height:0;overflow:hidden">${esc(preheader)}</div>
<div style="padding:24px 12px">
<div style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid ${C.cream};border-radius:18px;overflow:hidden;font-family:Montserrat,Helvetica,Arial,sans-serif;color:${C.ink}">
<div style="background:${C.navy};padding:26px 32px;text-align:center"><div style="font-family:Cardo,Georgia,serif;font-size:12px;letter-spacing:.3em;color:#F2C894">TRAVEL ADVENTURES BY EUNICE</div></div>
<div style="padding:34px 32px 8px">
<h1 style="margin:0 0 18px;font-family:'Crimson Text',Georgia,serif;font-style:italic;font-weight:400;font-size:32px;line-height:1.15;color:${C.navy}">${heading}</h1>
${inner}
</div>
<div style="padding:22px 32px 30px;border-top:1px solid ${C.cream};font-size:12px;line-height:1.65;color:${C.muted}">
Travel Adventures by Eunice is a trading name of Rosado Agency LLC, 30 N Gould St, Suite R, Sheridan, WY 82801, USA.<br>
Questions about your order: <a href="mailto:${SUPPORT_EMAIL}" style="color:${C.ctext}">${SUPPORT_EMAIL}</a> &nbsp;|&nbsp; <a href="${TERMS_URL}" style="color:${C.ctext}">Terms of Sale</a><br>
This is a message about your purchase, not a marketing email.
</div></div></div></body></html>`;
}

export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
