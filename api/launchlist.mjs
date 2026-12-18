import { brevo, env, json } from "./_lib/guides.mjs";

/**
 * 52 Weekends launch list sign-up (list 15), Brevo double opt-in.
 * Replaces the blind no-cors post to the Brevo form so the page can show a real
 * success or error message. DOI templates used by the API must carry the tag "optin".
 */
const LIST_WEEKENDS = 15;
const TPL_DOI = 48;
const EMAIL_RE = /^[^@\s]{1,64}@[^@\s]{1,255}\.[^@\s]{2,}$/;
const clean = (v, n = 120) => String(v ?? "").replace(/[^\w .:@/+-]/g, "").slice(0, n);

export async function POST(request) {
  if (!env("BREVO_GUIDES_API_KEY")) return json({ error: "Sign-up is not available right now. Please try again later." }, 503);
  let b;
  try { b = await request.json(); } catch { return json({ error: "Please try again." }, 400); }
  if (b.website) return json({ ok: true }); // honeypot
  const email = String(b.email ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return json({ error: "Please enter a valid email address." }, 400);
  if (b.consent !== true) return json({ error: "Please tick the box to confirm you would like our emails." }, 400);
  const origin = new URL(request.url).origin;
  const attributes = { WEEKENDS_EMAILS: true, LEAD_DAY: new Date().toISOString().slice(0, 10) };
  for (const k of ["SOURCE", "CAMPAIGN", "UTM_SOURCE", "UTM_MEDIUM", "UTM_CAMPAIGN", "UTM_CONTENT"]) {
    const v = clean(b[k.toLowerCase()]);
    if (v) attributes[k] = v;
  }
  try {
    await brevo("/contacts/doubleOptinConfirmation", {
      email,
      includeListIds: [LIST_WEEKENDS],
      templateId: TPL_DOI,
      redirectionUrl: `${origin}/?confirmed=52weekends&utm_source=brevo&utm_medium=email&utm_campaign=weekends2027_doi`,
      attributes,
    });
  } catch (e) {
    console.error("launchlist signup", e);
    return json({ error: "We couldn't add you just now. Please try again in a minute." }, 502);
  }
  return json({ ok: true });
}
