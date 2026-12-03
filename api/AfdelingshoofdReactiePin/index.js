const {
  getSollicitatiesTableClient,
  PARTITION_KEY,
  toSollicitatieDtoVoorAfdelingshoofd,
  metGewijzigdePin
} = require("../shared/sollicitatiesTable");
const { toegestaneVacatureIds } = require("../shared/afdelingshoofdToegang");
const { huidigeGebruiker } = require("../shared/huidigeGebruiker");

// Beveiligd via /api/afdelingshoofd/* (rol-check), plus hier nogmaals de
// afdelingsscope, zelfde patroon als AfdelingshoofdReactieToevoegen.
module.exports = async function (context, req) {
  const id = context.bindingData.id;
  const index = Number(context.bindingData.index);
  const gepind = req.body && req.body.gepind === true;
  const email = huidigeGebruiker(req);

  try {
    const toegestaan = await toegestaneVacatureIds(email);

    const tableClient = await getSollicitatiesTableClient();
    const sollicitatie = await tableClient.getEntity(PARTITION_KEY, id);

    if (!toegestaan.has(sollicitatie.vacatureId)) {
      context.res = { status: 403, body: { error: "Geen toegang tot deze sollicitatie" } };
      return;
    }

    const bijgewerkt = { ...sollicitatie };
    bijgewerkt.reactiesJson = metGewijzigdePin(sollicitatie, { index, gepind });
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
    if (error.code === "REACTIE_NIET_GEVONDEN") {
      context.res = { status: 404, body: { error: error.message } };
      return;
    }
    if (error.code === "MAX_GEPIND") {
      context.res = { status: 400, body: { error: error.message } };
      return;
    }
    context.log.error("Kon pin niet wijzigen", error.message);
    context.res = { status: 500, body: { error: "Kon pin niet wijzigen" } };
  }
};
