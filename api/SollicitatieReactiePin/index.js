const {
  getSollicitatiesTableClient,
  PARTITION_KEY,
  metGewijzigdePin,
  toSollicitatieDto
} = require("../shared/sollicitatiesTable");

// Beveiligd via /api/sollicitatiebeheer/* (hrbeheer-only). HR's kant van
// hetzelfde pinnen/unpinnen als AfdelingshoofdReactiePin: 1 gedeelde
// gepind-markering per reactie, zichtbaar voor beide kanten.
module.exports = async function (context, req) {
  const id = context.bindingData.id;
  const index = Number(context.bindingData.index);
  const gepind = req.body && req.body.gepind === true;

  try {
    const tableClient = await getSollicitatiesTableClient();
    const sollicitatie = await tableClient.getEntity(PARTITION_KEY, id);

    const bijgewerkt = { ...sollicitatie };
    bijgewerkt.reactiesJson = metGewijzigdePin(sollicitatie, { index, gepind });
    await tableClient.updateEntity(bijgewerkt, "Replace");

    context.res = {
      status: 200,
      headers: { "Content-Type": "application/json" },
      body: toSollicitatieDto(bijgewerkt)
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
