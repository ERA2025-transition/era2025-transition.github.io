import { FILES, json, loadOrder, ref, withinWithdrawal } from "./_lib/guides.mjs";

/** Download page data: what was bought and which state the order is in. */
export async function GET(request) {
  const q = Object.fromEntries(new URL(request.url).searchParams);
  const o = await loadOrder(q);
  if (o.error) return json({ error: o.error }, o.status);
  const { product, session } = o;
  const m = session.metadata;
  const state = m.cancelled_at ? "cancelled" : m.downloaded_at ? "downloaded" : "ready";
  return json({
    title: product.title,
    noun: product.noun,
    plural: product.plural,
    files: product.files.map((k) => ({ key: k, label: FILES[k].label })),
    state,
    cancelledAt: m.cancelled_at ?? null,
    canCancel: state === "ready" && withinWithdrawal(session),
    reference: ref(session.id),
  });
}
