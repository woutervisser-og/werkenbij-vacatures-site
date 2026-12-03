const { randomUUID } = require("crypto");
const { getVacaturesTableClient, PARTITION_KEY: VACATURE_PARTITION_KEY } = require("../shared/vacaturesTable");
const { getSollicitatiesTableClient, toEntity, toSollicitatieDto } = require("../shared/sollicitatiesTable");
const { verstuurMail } = require("../shared/mail");

// Voornaam/vacatureTitel zijn vrije tekst (voornaam zelfs rechtstreeks
// kandidaat-input, nergens anders gesanitized); dit gaat in een HTML-
// e-mailbody, dus escapen voordat het erin komt.
function escapeHtml(tekst) {
  return String(tekst || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// TODO (placeholder, Wouter levert de echte tekst later aan): simpele,
// niet-gelokaliseerde bevestiging dat de sollicitatie is binnengekomen.
// Geen statusafhankelijke varianten voor nu, zie FEATURES-BACKLOG.md
// categorie 3.
function bevestigingsmailInhoud({ voornaam, vacatureTitel }) {
  return {
    onderwerp: "Je sollicitatie is ontvangen",
    inhoudHtml: `<p>Beste ${escapeHtml(voornaam)},</p>
<p>Bedankt voor je sollicitatie voor de vacature "${escapeHtml(vacatureTitel)}" bij OG Clean Fuels. We hebben je sollicitatie goed ontvangen en nemen op korte termijn contact met je op.</p>
<p>Met vriendelijke groet,<br>Team Recruitment, OG Clean Fuels</p>`
  };
}

// Sluit ook <>"' uit (niet alleen whitespace/@): dit veld wordt later in
// /beheer getoond, dus e-mailadressen met HTML-opmaaktekens horen sowieso
// niet geldig te zijn, los van hoe de weergavecode ermee omgaat.
const EMAIL_REGEX = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/;

// Internationaal bedoeld (OG opereert in meerdere landen): alleen cijfers
// en een optionele voorloop-"+", geen land-specifiek formaat. Telefoon is
// optioneel, deze check geldt alleen als het veld is ingevuld.
const TELEFOON_REGEX = /^\+?[0-9]{7,15}$/;

// Publiek endpoint: een kandidaat is niet ingelogd. Het CV zelf is al apart
// geupload via CvUpload (net als een headerfoto eerst apart via
// MediaUpload gaat), dit endpoint slaat alleen de sollicitatie zelf op met
// een verwijzing naar dat bestand.
module.exports = async function (context, req) {
  const input = req.body || {};

  // Honeypot (zie solliciteer.js): een onzichtbaar veld dat een mens nooit
  // invult. Dit vangt ook bots die de pagina overslaan en dit endpoint
  // rechtstreeks aanroepen met de veldnaam uit de HTML. Doe alsof het
  // gelukt is, zonder iets op te slaan.
  if (input.website) {
    context.res = {
      status: 201,
      headers: { "Content-Type": "application/json" },
      body: { id: randomUUID(), status: "nieuw" }
    };
    return;
  }

  if (!input.vacatureId) {
    context.res = { status: 400, body: { error: "vacatureId is verplicht" } };
    return;
  }
  if (!input.voornaam || !input.achternaam) {
    context.res = { status: 400, body: { error: "Voornaam en achternaam zijn verplicht" } };
    return;
  }
  if (!input.email || !EMAIL_REGEX.test(input.email)) {
    context.res = { status: 400, body: { error: "Een geldig e-mailadres is verplicht" } };
    return;
  }
  if (input.telefoon && !TELEFOON_REGEX.test(input.telefoon.replace(/[\s\-().]/g, ""))) {
    context.res = { status: 400, body: { error: "Telefoonnummer is ongeldig" } };
    return;
  }
  if (!input.cv || !input.cv.naam) {
    context.res = { status: 400, body: { error: "CV ontbreekt" } };
    return;
  }
  if (input.toestemmingGegeven !== true) {
    context.res = { status: 400, body: { error: "Toestemming voor verwerking van je gegevens is verplicht" } };
    return;
  }

  try {
    const vacaturesTableClient = await getVacaturesTableClient();
    let vacatureTitel = "";
    try {
      const vacatureEntity = await vacaturesTableClient.getEntity(VACATURE_PARTITION_KEY, input.vacatureId);
      vacatureTitel = vacatureEntity.title || vacatureEntity.titel || "";
    } catch (error) {
      if (error.statusCode === 404) {
        context.res = { status: 400, body: { error: "Onbekende vacature" } };
        return;
      }
      throw error;
    }

    const id = randomUUID();
    const ingediendOp = new Date().toISOString();
    const entity = toEntity(
      id,
      {
        vacatureId: input.vacatureId,
        vacatureTitel,
        voornaam: input.voornaam,
        achternaam: input.achternaam,
        email: input.email,
        telefoon: input.telefoon,
        motivatie: input.motivatie,
        cvNaam: input.cv.naam,
        cvOorspronkelijkeNaam: input.cv.oorspronkelijkeNaam,
        motivatiebriefNaam: input.motivatiebrief && input.motivatiebrief.naam,
        motivatiebriefOorspronkelijkeNaam: input.motivatiebrief && input.motivatiebrief.oorspronkelijkeNaam
      },
      { ingediendOp, toestemmingGegevenOp: ingediendOp }
    );

    const sollicitatiesTableClient = await getSollicitatiesTableClient();
    await sollicitatiesTableClient.createEntity(entity);

    // Bevestigingsmail is een service aan de kandidaat, geen vereiste voor
    // de sollicitatie zelf: verstuurMail() faalt zelf altijd stil (zie
    // shared/mail.js), dus dit kan de 201 hieronder nooit in de weg zitten.
    await verstuurMail(context, {
      aan: input.email,
      ...bevestigingsmailInhoud({ voornaam: input.voornaam, vacatureTitel })
    });

    context.res = {
      status: 201,
      headers: { "Content-Type": "application/json" },
      body: toSollicitatieDto(entity)
    };
  } catch (error) {
    context.log.error("Kon sollicitatie niet opslaan", error.message);
    context.res = { status: 500, body: { error: "Kon sollicitatie niet opslaan" } };
  }
};
