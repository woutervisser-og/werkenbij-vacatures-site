const {
  getSollicitatiesTableClient,
  werkdagenWachtendOpBeoordeling
} = require("../shared/sollicitatiesTable");
const { getVacaturesTableClient, toVacatureDto } = require("../shared/vacaturesTable");
const { leidinggevendenVoorAfdeling } = require("../shared/afdelingshoofdenTable");
const { verstuurMail } = require("../shared/mail");
const { getInstellingen } = require("../shared/instellingenTable");

// Zelfde aanpak als SollicitatiesTick/VacaturesTick: Static Web Apps'
// managed Functions ondersteunen geen echte timer-triggers, dus ook dit is
// een gewone HTTP-Function, periodiek aangeroepen door een GitHub Actions
// workflow (zie .github/workflows/beoordelen-tick.yml), hergebruikt
// dezelfde secret.
const TICK_SECRET = process.env.VACATURES_TICK_SECRET;

// Optioneel: zonder SITE_URL wordt de kandidaatnaam in de mail gewoon geen
// link (dormant-safe, zelfde patroon als MAIL_AFZENDER/CV_UPLOAD_TOKEN_SECRET
// elders — dit blokkeert het versturen van de mail zelf niet).
const SITE_URL = (process.env.SITE_URL || "").replace(/\/$/, "");

function escapeHtml(tekst) {
  return String(tekst || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function kandidaatRegel({ id, naam, vacatureTitel }) {
  const veiligeNaam = escapeHtml(naam || "(onbekend)");
  const veiligeVacature = escapeHtml(vacatureTitel || "—");
  if (!SITE_URL) return `<li>${veiligeNaam} — ${veiligeVacature}</li>`;
  const link = `${SITE_URL}/afdelingshoofd/dossier?id=${encodeURIComponent(id)}`;
  return `<li><a href="${link}">${veiligeNaam}</a> — ${veiligeVacature}</li>`;
}

// Duidelijke knop naar het portaal, niet alleen de kandidaatnamen als
// link in de lijst — inline styles, geen <style>-blok of een echt
// <button>-element: dat wordt door te veel e-mailclients onbetrouwbaar
// weergegeven, een gestylede <a> is de gangbare, veilige aanpak voor een
// "knop" in HTML-mail. Zelfde dormant-patroon als de kandidaatlinks:
// zonder SITE_URL geen knop, i.p.v. een kapotte link.
function portaalKnop() {
  if (!SITE_URL) return "";
  return `<p style="margin:24px 0 0;">
    <a href="${SITE_URL}/leidinggevende" style="display:inline-block;background:#F18700;color:#ffffff;text-decoration:none;padding:10px 22px;border-radius:6px;font-weight:bold;font-family:Arial,sans-serif;">Bekijk in het portaal</a>
  </p>`;
}

function digestMailInhoud(intro, kandidaten) {
  return `<p>${intro}</p><ul>${kandidaten.map(kandidaatRegel).join("")}</ul>${portaalKnop()}`;
}

function naarKandidaat(entity) {
  return {
    id: entity.rowKey,
    naam: `${entity.voornaam || ""} ${entity.achternaam || ""}`.trim(),
    vacatureTitel: entity.vacatureTitel
  };
}

module.exports = async function (context, req) {
  const meegestuurdeSecret = req.headers["x-tick-secret"];
  if (!TICK_SECRET || meegestuurdeSecret !== TICK_SECRET) {
    context.res = { status: 401, body: { error: "Ongeldige of ontbrekende secret" } };
    return;
  }

  const proefdraai = req.query.proefdraai === "1" || req.query.proefdraai === "true";
  const { beoordelenWerkdagenDrempel } = await getInstellingen();

  const sollicitatiesTableClient = await getSollicitatiesTableClient();
  const vacaturesTableClient = await getVacaturesTableClient();

  // Vacature-id -> afdeling, 1x opgehaald i.p.v. per sollicitatie opnieuw.
  const afdelingPerVacatureId = new Map();
  for await (const vacatureEntity of vacaturesTableClient.listEntities()) {
    afdelingPerVacatureId.set(vacatureEntity.rowKey, toVacatureDto(vacatureEntity).department);
  }

  const nieuweMeldingen = [];
  const herinneringen = [];

  for await (const entity of sollicitatiesTableClient.listEntities()) {
    if (entity.status !== "beoordelen") continue;
    const afdeling = afdelingPerVacatureId.get(entity.vacatureId);
    if (!afdeling) continue; // vacature weg of zonder afdeling: niemand om te mailen

    if (!entity.beoordelenInitieelGemeldOp) {
      nieuweMeldingen.push({ entity, afdeling });
    }

    const werkdagen = werkdagenWachtendOpBeoordeling(entity);
    if (werkdagen !== null && werkdagen >= beoordelenWerkdagenDrempel && !entity.beoordelenHerinneringGemeldOp) {
      herinneringen.push({ entity, afdeling });
    }
  }

  // Groeperen per leidinggevende-e-mailadres: 1 afdeling kan aan meerdere
  // leidinggevenden gekoppeld zijn (iedereen gekoppeld krijgt de mail,
  // besloten met Wouter, 8 dec), en 1 leidinggevende kan aan meerdere
  // afdelingen gekoppeld zijn — vandaar cachen op afdeling i.p.v. per item
  // opnieuw opzoeken.
  const leidinggevendenCache = new Map();
  async function haalLeidinggevenden(afdeling) {
    if (!leidinggevendenCache.has(afdeling)) {
      leidinggevendenCache.set(afdeling, await leidinggevendenVoorAfdeling(afdeling));
    }
    return leidinggevendenCache.get(afdeling);
  }

  async function groepeerPerEmail(items) {
    const perEmail = new Map();
    for (const item of items) {
      const emails = await haalLeidinggevenden(item.afdeling);
      for (const email of emails) {
        if (!perEmail.has(email)) perEmail.set(email, []);
        perEmail.get(email).push(item);
      }
    }
    return perEmail;
  }

  const nieuwPerEmail = await groepeerPerEmail(nieuweMeldingen);
  const herinneringPerEmail = await groepeerPerEmail(herinneringen);

  const mailplan = {
    nieuw: [...nieuwPerEmail].map(([email, items]) => ({ email, aantal: items.length })),
    herinnering: [...herinneringPerEmail].map(([email, items]) => ({ email, aantal: items.length }))
  };

  let verzonden = null;

  if (!proefdraai) {
    verzonden = { nieuw: [], herinnering: [] };

    for (const [email, items] of nieuwPerEmail) {
      const kandidaten = items.map(({ entity }) => naarKandidaat(entity));
      const meervoud = kandidaten.length === 1 ? "" : "en";
      const ok = await verstuurMail(context, {
        aan: email,
        onderwerp: `${kandidaten.length} kandida${meervoud ? "ten" : "at"} klaar om te beoordelen`,
        inhoudHtml: digestMailInhoud(
          `Er sta${meervoud ? "an" : "at"} ${kandidaten.length} kandida${meervoud ? "ten" : "at"} voor je klaar om te beoordelen:`,
          kandidaten
        )
      });
      if (ok) verzonden.nieuw.push({ email, aantal: kandidaten.length });
    }

    for (const [email, items] of herinneringPerEmail) {
      const kandidaten = items.map(({ entity }) => naarKandidaat(entity));
      const meervoud = kandidaten.length === 1 ? "" : "en";
      const ok = await verstuurMail(context, {
        aan: email,
        onderwerp: `Herinnering: ${kandidaten.length} kandida${meervoud ? "ten wachten" : "at wacht"} al ${beoordelenWerkdagenDrempel}+ werkdagen op je reactie`,
        inhoudHtml: digestMailInhoud(
          `Deze kandida${meervoud ? "ten wachten" : "at wacht"} al ${beoordelenWerkdagenDrempel} werkdagen of langer op een reactie van jou:`,
          kandidaten
        )
      });
      if (ok) verzonden.herinnering.push({ email, aantal: kandidaten.length });
    }

    const nu = new Date().toISOString();
    for (const { entity } of nieuweMeldingen) {
      await sollicitatiesTableClient.updateEntity(
        { partitionKey: entity.partitionKey, rowKey: entity.rowKey, beoordelenInitieelGemeldOp: nu },
        "Merge"
      );
    }
    for (const { entity } of herinneringen) {
      await sollicitatiesTableClient.updateEntity(
        { partitionKey: entity.partitionKey, rowKey: entity.rowKey, beoordelenHerinneringGemeldOp: nu },
        "Merge"
      );
    }
  }

  context.res = {
    status: 200,
    headers: { "Content-Type": "application/json" },
    body: {
      proefdraai,
      werkdagenDrempel: beoordelenWerkdagenDrempel,
      mailplan,
      verzonden
    }
  };
};
