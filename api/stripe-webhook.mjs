import {
  P, REPLY_TO, SENDER, brevo, button, downloadUrl, emailShell, esc, getPaidSession, json,
  markSession, productForPaymentLink, signoff, verifyStripeSignature,
} from "./_lib/guides.mjs";

/**
 * Stripe -> delivery. Endpoint: https://adventureseunice.com/api/stripe-webhook
 * Event: checkout.session.completed
 * 1) re-reads the session from Stripe (never trusts the event body alone)
 * 2) emails the buyer their download link (sent once per order)
 * 3) adds the buyer to the Brevo buyers list (order messages only, no marketing)
 */
export async function POST(request) {
  const raw = await request.text();
  if (!verifyStripeSignature(raw, request.headers.get("stripe-signature"))) {
    return json({ error: "Invalid signature" }, 400);
  }
  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    return json({ error: "Invalid payload" }, 400);
  }
  if (event.type !== "checkout.session.completed") return json({ ignored: event.type });

  const session = await getPaidSession(event.data?.object?.id ?? "");
  if (!session) return json({ ignored: "not paid" });
  const product = productForPaymentLink(session.paymentLink);
  if (!product) return json({ ignored: "not one of our products" });
  if (session.metadata.delivered_at) return json({ ignored: "already delivered" });

  const first = session.name.split(" ")[0];
  const inner = `<p style="${P}">${first ? `Hi ${esc(first)},` : "Hello,"}</p>
<p style="${P}">Thank you for buying <strong>${esc(product.title)}</strong>. Your ${product.noun} ${product.plural ? "are" : "is"} ready.</p>
${button(downloadUrl(product.slug, session.id), "Go to your download")}
${product.extra ? `<p style="${P}">${product.extra}</p>` : ""}
<p style="${P}">Before the download starts, the page asks you to confirm that you want immediate access. Once the download starts, the 14-day right to cancel no longer applies. Until then you can cancel within 14 days of purchase with the &ldquo;Cancel my purchase&rdquo; button on the same page, or by replying to this email.</p>
<p style="${P}">Your receipt comes separately from Link, which processes payments for us. The charge shows on your statement as LINK.COM* TRAVEL ADV B.</p>
${signoff("Pick your weekend. Put a date on it.")}`;

  try {
    await brevo("/smtp/email", {
      sender: SENDER,
      replyTo: REPLY_TO,
      to: [{ email: session.email, ...(session.name ? { name: session.name } : {}) }],
      subject: product.subject,
      tags: ["order-delivery", product.slug],
      htmlContent: emailShell(`Your ${product.noun} ${product.plural ? "are" : "is"} ready to download.`, product.heading, inner),
    });
  } catch (e) {
    console.error("[stripe-webhook] delivery email failed", e);
    return json({ error: "Delivery failed" }, 500); // Stripe retries, so the buyer still gets it
  }

  try {
    await markSession(session.id, { delivered_at: new Date().toISOString() });
  } catch (e) {
    console.error("[stripe-webhook] could not record delivery (non-fatal)", e);
  }

  const listId = Number(process.env.BREVO_BUYERS_LIST_ID);
  if (listId) {
    try {
      await brevo("/contacts", { email: session.email, updateEnabled: true, listIds: [listId] });
    } catch (e) {
      console.error("[stripe-webhook] buyers list update failed (non-fatal)", e);
    }
  }
  return json({ delivered: true });
}
