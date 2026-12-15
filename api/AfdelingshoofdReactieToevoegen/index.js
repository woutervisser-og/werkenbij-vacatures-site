const {
  getSollicitatiesTableClient,
  PARTITION_KEY,
  toSollicitatieDtoVoorAfdelingshoofd,
  metNieuweReactie
} = require("../shared/sollicitatiesTable");
const { toegestaneVacatureIds } = require("../shared/afdelingshoofdToegang");
const { huidigeGebruiker } = require("../shared/huidigeGebruiker");

// Vaste actieknoppen boven het dossier (zie afdelingshoofd/dossier/index.html);
// alleen deze 3 waardes worden opgeslagen, al het andere wordt genegeerd.
const TOEGESTANE_ACTIETYPES = new Set(["uitnodigen", "niet_verder", "on_hold"]);

// Beveiligd via /api/afdelingshoofd/* (rol-check), plus hier nogmaals de
// afdelingsscope: een afdelingshoofd mag alleen reageren op sollicitaties
// binnen zijn eigen afdeling(en), ook al is het sollicitatie-id te raden.
module.exports = async function (context, req) {
  const id = context.bindingData.id;
  const email = huidigeGebruiker(req);
  const tekst = ((req.body && req.body.tekst) || "").trim();
  const actieTypeRuw = (req.body && req.body.actieType) || "";
  const actieType = TOEGESTANE_ACTIETYPES.has(actieTypeRuw) ? actieTypeRuw : undefined;

  if (!tekst) {
    context.res = { status: 400, body: { error: "Reactietekst is verplicht" } };
    return;
  }

  try {
    const toegestaan = await toegestaneVacatureIds(email);

    const tableClient = await getSollicitatiesTableClient();
    const sollicitatie = await tableClient.getEntity(PARTITION_KEY, id);

    if (!toegestaan.has(sollicitatie.vacatureId)) {
      context.res = { status: 403, body: { error: "Geen toegang tot deze sollicitatie" } };
      return;
    }

    const bijgewerkt = { ...sollicitatie };
    bijgewerkt.reactiesJson = metNieuweReactie(sollicitatie, { tekst, auteur: email, rol: "afdelingshoofd", actieType });
    await tableClient.updateEntity(bijgewerkt, "Replace");

    context.res = {
      status: 200,
      headers: { "Content-Type": "application/json" },
      body: toSollicitatieDtoVoorAfdelingshoofd(bijgewerkt)
    };
  } catch (error) {
    if (error.statusCode === 404) {
      context.res = { status: 404, body: { error: "Sollicitatie niet gevonden" } };
      return;
    }
    context.log.error("Kon reactie niet opslaan", error.message);
    context.res = { status: 500, body: { error: "Kon reactie niet opslaan" } };
  }
};
