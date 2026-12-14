const { updateInstellingen } = require("../shared/instellingenTable");

// Toegang beperkt via de route-restrictie op /api/sollicitatiebeheer/*
// in staticwebapp.config.json (hrbeheer-only), niet hier in de Function
// zelf.
module.exports = async function (context, req) {
  try {
    const bijgewerkt = await updateInstellingen(req.body || {});
    context.res = {
      status: 200,
      headers: { "Content-Type": "application/json" },
      body: bijgewerkt
    };
  } catch (error) {
    if (error.message && !error.statusCode) {
      context.res = { status: 400, body: { error: error.message } };
      return;
    }
    context.log.error("Kon instellingen niet opslaan", error.message);
    context.res = { status: 500, body: { error: "Kon instellingen niet opslaan" } };
  }
};
