const { TableClient } = require("@azure/data-tables");

const CONNECTION_STRING = process.env.AZURE_STORAGE_CONNECTION_STRING;
const TABLE_NAME = "Instellingen";

// 1 vaste rij (singleton), zelfde aanpak als de andere tabellen maar dan
// met maar 1 entiteit: er is maar 1 set instellingen voor de hele site.
const PARTITION_KEY = "instellingen";
const ROW_KEY = "instellingen";

// Standaardwaarden: dit zijn de getallen die tot nu toe hardcoded in de
// code stonden (zie git-historie van api/shared/sollicitatiesTable.js en
// api/shared/cvBijlagenContainer.js). Gebruikt zolang er nog geen rij in
// de tabel staat (eerste gebruik) en als terugvalwaarde per veld als een
// oudere rij een nieuwer veld nog niet heeft.
const STANDAARDWAARDEN = {
  beoordelenWerkdagenDrempel: 9,
  bewaartermijnDagen: 183,
  agingGroenTotDagen: 3,
  agingOranjeTotDagen: 7,
  maxBestandsgrootteMb: 5
};

// Grenzen per veld: voorkomt dat een typefout (bv. 0 of een negatief
// getal) de beoordelen-/retentie-logica stilletjes breekt. Ruim genoeg
// om elk redelijk HR-besluit toe te staan.
const GRENZEN = {
  beoordelenWerkdagenDrempel: { min: 1, max: 60 },
  bewaartermijnDagen: { min: 30, max: 3650 },
  agingGroenTotDagen: { min: 1, max: 60 },
  agingOranjeTotDagen: { min: 1, max: 90 },
  maxBestandsgrootteMb: { min: 1, max: 50 }
};

let tableClientPromise;

function getInstellingenTableClient() {
  if (!tableClientPromise) {
    tableClientPromise = (async () => {
      const isLocalEmulator = CONNECTION_STRING && CONNECTION_STRING.includes("http://");
      const client = TableClient.fromConnectionString(
        CONNECTION_STRING,
        TABLE_NAME,
        isLocalEmulator ? { allowInsecureConnection: true } : undefined
      );
      await client.createTable();
      return client;
    })().catch(error => {
      // Niet een mislukte poging permanent laten "vastzitten" voor de
      // levensduur van deze Function-instance, zie mediaContainer.js.
      tableClientPromise = null;
      throw error;
    });
  }
  return tableClientPromise;
}

function toDto(entity) {
  const dto = {};
  for (const veld of Object.keys(STANDAARDWAARDEN)) {
    const waarde = entity ? entity[veld] : undefined;
    dto[veld] = typeof waarde === "number" ? waarde : STANDAARDWAARDEN[veld];
  }
  return dto;
}

// Gebruikt door elke Function die een van deze waarden nodig heeft
// (BeoordelenTick, SollicitatiesTick, CvUpload, en de frontend via
// InstellingenGet). Geeft de standaardwaarden terug als er nog nooit
// iets opgeslagen is (eerste gebruik na deze feature), zodat niets
// breekt voordat HR zelf iets instelt.
async function getInstellingen() {
  const tableClient = await getInstellingenTableClient();
  try {
    const entity = await tableClient.getEntity(PARTITION_KEY, ROW_KEY);
    return toDto(entity);
  } catch (error) {
    if (error.statusCode === 404) return toDto(null);
    throw error;
  }
}

// Valideert en slaat alleen de meegegeven velden op (gedeeltelijke
// update), gemerged met wat er al stond. Gooit een Error met een
// gebruiksvriendelijke boodschap bij een ongeldige waarde, zodat de
// Function die aanroept 'm direct als 400-foutmelding kan doorgeven.
async function updateInstellingen(patch) {
  const huidig = await getInstellingen();
  const nieuw = { ...huidig };

  for (const veld of Object.keys(STANDAARDWAARDEN)) {
    if (!(veld in patch)) continue;
    const waarde = Number(patch[veld]);
    const { min, max } = GRENZEN[veld];
    if (!Number.isInteger(waarde) || waarde < min || waarde > max) {
      throw new Error(`${veld} moet een geheel getal zijn tussen ${min} en ${max}`);
    }
    nieuw[veld] = waarde;
  }

  if (nieuw.agingGroenTotDagen >= nieuw.agingOranjeTotDagen) {
    throw new Error("agingGroenTotDagen moet kleiner zijn dan agingOranjeTotDagen");
  }

  const tableClient = await getInstellingenTableClient();
  await tableClient.upsertEntity(
    { partitionKey: PARTITION_KEY, rowKey: ROW_KEY, ...nieuw },
    "Merge"
  );
  return nieuw;
}

module.exports = {
  STANDAARDWAARDEN,
  GRENZEN,
  getInstellingen,
  updateInstellingen
};
