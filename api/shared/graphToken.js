const fetch = require("node-fetch");

// Gedeeld client-credentials-token voor Microsoft Graph (App Registration
// "Werkenbij-HR-Portaal"), gebruikt door elke Function die namens de app
// zelf (niet namens een ingelogde gebruiker) bij Graph moet zijn: de
// groepscheck in GetRoles, en mail versturen (zie mail.js). Welke Graph-
// permissies daadwerkelijk werken hangt af van wat er op die App
// Registration is toegevoegd en geconsenteerd, dit haalt alleen het token
// op.
async function haalGraphToken(context, gebruikOmschrijving) {
  const tenantId = process.env.HR_TENANT_ID;
  const clientId = process.env.HR_CLIENT_ID;
  const clientSecret = process.env.HR_CLIENT_SECRET;
  if (!tenantId || !clientId || !clientSecret) return null;

  const tokenResponse = await fetch(
    `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        scope: "https://graph.microsoft.com/.default",
        grant_type: "client_credentials"
      })
    }
  );
  const tokenData = await tokenResponse.json();

  if (!tokenData.access_token) {
    context.log.error(`Kon geen Graph-token ophalen (${gebruikOmschrijving})`, {
      status: tokenResponse.status,
      tokenData
    });
    return null;
  }
  return tokenData.access_token;
}

module.exports = { haalGraphToken };
