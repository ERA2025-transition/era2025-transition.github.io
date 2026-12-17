import {
  P, RECORDS_EMAIL, REPLY_TO, SENDER, WAIVER_TEXT, brevo, emailShell, esc, fileToken, json,
  loadOrder, markSession, quote, ref, signoff, when,
} from "./_lib/guides.mjs";

/**
 * The buyer ticks the immediate-access box on the download page.
 * First time: records the date on the order, emails the buyer a confirmation of their
 * express consent and acknowledgement (durable medium, Consumer Rights Directive art. 8(7)),
 * copied to the records address. Then returns 10-minute links to each file.
 */
export async function POST(request) {
  let b;
  try {
    b = await request.json();
  } catch {
    return json({ error: "Invalid request." }, 400);
  }
  if (b.consent !== true) return json({ error: "Please tick the box to continue." }, 400);
  const o = await loadOrder({ p: String(b.p ?? ""), s: String(b.s ?? ""), t: String(b.t ?? "") });
  if (o.error) return json({ error: o.error }, o.status);
  const { product, session } = o;
  if (session.metadata.cancelled_at) {
    return json({ error: "This order was cancelled, so the download is no longer available." }, 403);
  }

  if (!session.metadata.downloaded_at) {
    const now = new Date();
    const inner = `<p style="${P}">This confirms your order of <strong>${esc(product.title)}</strong> (order reference ${esc(ref(session.id))}).</p>
<p style="${P}">On ${esc(when(now))} you ticked this box on the download page, before your download started:</p>
${quote(WAIVER_TEXT)}
<p style="${P}">Our Terms of Sale still protect you: if a file is faulty, incomplete or not as described, tell us within 30 days of purchase and we&rsquo;ll fix it or refund you. Just reply to this email.</p>
<p style="${P}">Keep this email for your records.</p>
${signoff("")}`;
    try {
      await brevo("/smtp/email", {
        sender: SENDER,
        replyTo: REPLY_TO,
        to: [{ email: session.email }],
        bcc: [{ email: RECORDS_EMAIL() }],
        subject: `Confirmation: immediate access to ${product.shortTitle}`,
        tags: ["order-consent", product.slug],
        htmlContent: emailShell("Your record of the access confirmation.", "Your access confirmation.", inner),
      });
      await markSession(session.id, { downloaded_at: now.toISOString() });
    } catch (e) {
      console.error("[consent] failed", e);
      return json({ error: `Something went wrong. Please try again or email ${REPLY_TO.email}.` }, 502);
    }
  }

  const q = (k) =>
    `/api/file?p=${encodeURIComponent(product.slug)}&s=${encodeURIComponent(session.id)}&f=${k}&ft=${fileToken(product.slug, session.id, k)}`;
  return json({ files: product.files.map((k) => ({ key: k, url: q(k) })) });
}
