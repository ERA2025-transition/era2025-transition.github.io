import {
  P, RECORDS_EMAIL, REPLY_TO, SENDER, brevo, emailShell, esc, json, loadOrder, markSession,
  ref, signoff, when, withinWithdrawal,
} from "./_lib/guides.mjs";

/**
 * EU withdrawal function (Consumer Rights Directive art. 11a): step 2, "Confirm cancellation".
 * Records the cancellation on the order, blocks the download, sends the buyer an
 * acknowledgement of receipt with date and time (durable medium), and tells the
 * records address to issue the refund in Stripe.
 */
export async function POST(request) {
  let b;
  try {
    b = await request.json();
  } catch {
    return json({ error: "Invalid request." }, 400);
  }
  if (b.confirm !== true) return json({ error: "Please confirm the cancellation." }, 400);
  const o = await loadOrder({ p: String(b.p ?? ""), s: String(b.s ?? ""), t: String(b.t ?? "") });
  if (o.error) return json({ error: o.error }, o.status);
  const { product, session } = o;
  const m = session.metadata;
  if (m.cancelled_at) return json({ cancelled: true, at: m.cancelled_at });
  if (m.downloaded_at) {
    return json({ error: `The download has already started, so the 14-day right to cancel no longer applies. If something is wrong with the file, email ${REPLY_TO.email} and we'll fix it or refund you.` }, 409);
  }
  if (!withinWithdrawal(session)) {
    return json({ error: `The 14-day cancellation period has ended. If something is wrong, email ${REPLY_TO.email}.` }, 409);
  }

  const now = new Date();
  const r = ref(session.id);
  const inner = `<p style="${P}">We received your cancellation of <strong>${esc(product.title)}</strong> (order reference ${esc(r)}) on ${esc(when(now))}.</p>
<p style="${P}">Your full payment will be refunded to the card you paid with within 14 days. You don&rsquo;t need to do anything else. Your download link no longer works.</p>
<p style="${P}">If you cancelled by mistake, reply to this email and we&rsquo;ll help.</p>
${signoff("")}`;
  try {
    await markSession(session.id, { cancelled_at: now.toISOString() });
    await brevo("/smtp/email", {
      sender: SENDER,
      replyTo: REPLY_TO,
      to: [{ email: session.email }],
      subject: `We received your cancellation: ${product.shortTitle}`,
      tags: ["order-cancel", product.slug],
      htmlContent: emailShell("Your cancellation is confirmed and your refund is on its way.", "Your cancellation is received.", inner),
    });
    await brevo("/smtp/email", {
      sender: SENDER,
      to: [{ email: RECORDS_EMAIL() }],
      subject: `ACTION: refund order ${r} (${product.shortTitle})`,
      tags: ["order-cancel-internal"],
      textContent: `A buyer cancelled within the 14-day period before downloading.\n\nProduct: ${product.title}\nBuyer: ${session.email}\nCheckout Session: ${session.id}\nCancelled: ${when(now)}\n\nRefund the full amount in the Stripe dashboard within 14 days (Payments > find the email > Refund).`,
    });
  } catch (e) {
    console.error("[cancel] failed", e);
    return json({ error: `Something went wrong. Please try again or email ${REPLY_TO.email}.` }, 502);
  }
  return json({ cancelled: true, at: now.toISOString() });
}
