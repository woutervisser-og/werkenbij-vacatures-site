const fetch = require("node-fetch");
const { haalGraphToken } = require("./graphToken");

// Gedeelde mailbox die als afzender optreedt (recruitment@ogcleanfuels.com),
// zie FEATURES-BACKLOG.md categorie 6 voor de achterliggende keuze (Graph
// Mail.Send, gedeelde mailbox i.p.v. Iska's persoonlijke postvak). Deze
// Application Setting bestaat bewust nog niet meteen: zolang hij leeg is
// (of de App Registration nog geen Mail.Send-permissie + admin consent
// heeft) stuurt dit stil niets, i.p.v. de aanroepende Function te laten
// crashen op een mailfunctie die nog niet is ingericht.
const AFZENDER = process.env.MAIL_AFZENDER;

// Verstuurt 1 mail via Microsoft Graph ("sendMail", namens AFZENDER). Geeft
// true/false terug, gooit nooit: een mail die niet (meer) verstuurd kan
// worden mag nooit de aanroepende actie (bv. een sollicitatie opslaan) laten
// mislukken, dat is losstaand van de kernfunctionaliteit.
async function verstuurMail(context, { aan, onderwerp, inhoudHtml }) {
  if (!AFZENDER) return false;

  try {
    const token = await haalGraphToken(context, "mail versturen");
    if (!token) return false;

    const response = await fetch(
      `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(AFZENDER)}/sendMail`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          message: {
            subject: onderwerp,
            body: { contentType: "HTML", content: inhoudHtml },
            toRecipients: [{ emailAddress: { address: aan } }]
          },
          saveToSentItems: true
        })
      }
    );

    if (!response.ok) {
      const tekst = await response.text();
      context.log.error("Mail versturen mislukt", { status: response.status, tekst });
      return false;
    }
    return true;
  } catch (error) {
    context.log.error("Onverwachte fout bij mail versturen", error.message);
    return false;
  }
}

module.exports = { verstuurMail };
