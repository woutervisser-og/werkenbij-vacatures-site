const { getInstellingen } = require("../shared/instellingenTable");

// Toegang wordt beperkt via de route-restrictie op /api/instellingen in
// staticwebapp.config.json (hrbeheer + afdelingshoofd): beide schermen
// tonen immers een aging-indicator die op deze waarden gebaseerd is,
// alleen HR mag ze wijzigen (zie InstellingenUpdate).
module.exports = async function (context, req) {
  try {
    const instellingen = await getInstellingen();
    context.res = {
      status: 200,
      headers: { "Content-Type": "application/json" },
      body: instellingen
    };
  } catch (error) {
    context.log.error("Kon instellingen niet ophalen", error.message);
    context.res = { status: 500, body: { error: "Kon instellingen niet ophalen" } };
  }
};
