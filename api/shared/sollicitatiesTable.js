const { TableClient } = require("@azure/data-tables");

const CONNECTION_STRING = process.env.AZURE_STORAGE_CONNECTION_STRING;
const TABLE_NAME = "Sollicitaties";

// Zelfde aanpak als vacaturesTable.js: 1 vaste PartitionKey, het aantal
// sollicitaties is klein genoeg om in 1 partitie te passen.
const PARTITION_KEY = "sollicitatie";

// Fases in vaste volgorde (het sollicitatieproces zoals dat in het
// beheerportaal doorlopen wordt), plus "on_hold" en de 2 exit-statussen,
// allemaal vanuit elke fase bereikbaar (geen vaste "volgende stap" in de
// lijn). Expliciet opgebouwd i.p.v. met .slice(), zodat de indeling niet
// van de array-volgorde afhangt.
const BORD_FASES = ["nieuw", "screening", "beoordelen", "eerste_gesprek", "tweede_gesprek", "aanbod", "aangenomen"];
// Bewust GEEN exit-status: een sollicitatie "on hold" is niet afgerond,
// kan altijd terug de actieve lijn in, en valt dus niet onder de AVG-
// bewaartermijn hieronder (die alleen EXIT_STATUSSEN raakt).
const ON_HOLD_STATUS = "on_hold";
const EXIT_STATUSSEN = ["afgewezen", "ingetrokken"];
const ALLOWED_STATUSSEN = [...BORD_FASES, ON_HOLD_STATUS, ...EXIT_STATUSSEN];

// De AVG-bewaartermijn en de werkdagendrempel voor "Beoordelen" zaten
// hier vroeger als vaste constanten (183 dagen resp. 9 werkdagen). Sinds
// de Instellingen-tabel (api/shared/instellingenTable.js) stelt HR deze
// zelf in via beheer/instellingen; de standaardwaarden daar zijn gelijk
// aan wat hier stond. BeoordelenTick en SollicitatiesTick lezen nu bij
// elke run getInstellingen() i.p.v. deze constanten te importeren.

let tableClientPromise;

function getSollicitatiesTableClient() {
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

// vacatureTitel wordt gedenormaliseerd opgeslagen (op het moment van
// solliciteren), zodat het beheeroverzicht die kan tonen zonder voor elke
// rij de bijbehorende vacature te moeten opzoeken (die kan intussen ook
// verwijderd zijn).
//
// statusHistory is de audit trail achter het losse "status"-veld: elke
// wijziging (ook de allereerste, bij het indienen) is 1 entry met
// from/to/timestamp/user. Table Storage kent geen geneste arrays, dus
// net als bij vacatures' "translationsJson" wordt dit als JSON-string
// opgeslagen ("statusHistoryJson").
// toegevoegdDoor is alleen gezet als HR deze sollicitatie zelf heeft
// aangemaakt (zie SollicitatieCreateIntern, voor kandidaten die buiten
// het publieke formulier om binnenkomen); bij een normale sollicitatie
// blijft dit leeg en is de audit trail-gebruiker gewoon "kandidaat".
// toestemmingGegevenOp is het AVG-bewijs dat er toestemming is gegeven
// (publiek formulier: de kandidaat zelf via de verplichte checkbox;
// handmatig toegevoegd: HR bevestigt zelf een rechtsgrond te hebben, zie
// SollicitatieCreateIntern) — altijd gezet, nooit optioneel.
function toEntity(id, sollicitatie, { ingediendOp, toegevoegdDoor, toestemmingGegevenOp }) {
  const status = sollicitatie.status || "nieuw";
  return {
    partitionKey: PARTITION_KEY,
    rowKey: id,
    vacatureId: sollicitatie.vacatureId || "",
    vacatureTitel: sollicitatie.vacatureTitel || "",
    voornaam: sollicitatie.voornaam || "",
    achternaam: sollicitatie.achternaam || "",
    email: sollicitatie.email || "",
    telefoon: sollicitatie.telefoon || "",
    motivatie: sollicitatie.motivatie || "",
    cvNaam: sollicitatie.cvNaam || "",
    cvOorspronkelijkeNaam: sollicitatie.cvOorspronkelijkeNaam || "",
    motivatiebriefNaam: sollicitatie.motivatiebriefNaam || "",
    motivatiebriefOorspronkelijkeNaam: sollicitatie.motivatiebriefOorspronkelijkeNaam || "",
    // Max 2 extra, optionele bijlagen naast CV/motivatiebrief (Groep 4
    // stap C, 16 dec) — puur downloads in het dossier, geen voorvertoning
    // (zie maakBijlageDownloadRij in de dossierschermen).
    extraBijlage1Naam: sollicitatie.extraBijlage1Naam || "",
    extraBijlage1OorspronkelijkeNaam: sollicitatie.extraBijlage1OorspronkelijkeNaam || "",
    extraBijlage2Naam: sollicitatie.extraBijlage2Naam || "",
    extraBijlage2OorspronkelijkeNaam: sollicitatie.extraBijlage2OorspronkelijkeNaam || "",
    status,
    statusHistoryJson: JSON.stringify([
      { from: null, to: status, timestamp: ingediendOp, user: toegevoegdDoor || "kandidaat" }
    ]),
    notities: "",
    handmatigToegevoegdDoor: toegevoegdDoor || "",
    toestemmingGegevenOp: toestemmingGegevenOp || "",
    gelezenOp: "",
    ingediendOp
  };
}

// Voegt 1 entry toe aan de bestaande statusHistory van een entity, en
// geeft de nieuwe "statusHistoryJson"-waarde terug (nog niet opgeslagen).
// Een entity van vóór deze wijziging heeft nog geen statusHistoryJson —
// valt dan terug op een lege lijst, geen migratiescript nodig.
function metNieuweStatusHistory(entity, { van, naar, gebruiker }) {
  const bestaandeHistory = JSON.parse(entity.statusHistoryJson || "[]");
  const nieuweHistory = [
    ...bestaandeHistory,
    { from: van, to: naar, timestamp: new Date().toISOString(), user: gebruiker }
  ];
  return JSON.stringify(nieuweHistory);
}

// Zelfde aanpak als metNieuweStatusHistory, maar voor het gesprek tussen
// HR en afdelingshoofden over deze kandidaat ("inlezen op een kandidaat,
// maar ook reactie achterlaten na een gesprek"). Bewust een apart veld,
// niet toegevoegd aan HR's eigen "notities": die blijft HR-only. rol is
// "hr" of "afdelingshoofd", zodat de chatlog de 2 kanten kan onderscheiden.
// actieType is optioneel en alleen van toepassing op de 3 vaste
// acties-knoppen van het afdelingshoofd (uitnodigen/niet_verder/on_hold,
// zie afdelingshoofd/dossier/index.html) — puur om die knop later als
// "actief" te kunnen herkennen, los van de (vrije, dynamische) chattekst.
function metNieuweReactie(entity, { tekst, auteur, rol, actieType }) {
  const bestaandeReacties = JSON.parse(entity.reactiesJson || "[]");
  const nieuweReactie = { tekst, auteur, rol, timestamp: new Date().toISOString() };
  if (actieType) nieuweReactie.actieType = actieType;
  const nieuweReacties = [...bestaandeReacties, nieuweReactie];
  return JSON.stringify(nieuweReacties);
}

// Maximaal 2 tegelijk gepinde berichten per chatlog (HR en afdelingshoofd
// kunnen allebei pinnen/unpinnen, zichtbaar voor beide kanten — het is 1
// gedeelde lijst, geen aparte pin-status per rol). "index" is de positie
// in de reacties-array; die ligt vast zodra een reactie is toegevoegd
// (reacties worden nooit verwijderd of herordend), dus een losse id per
// reactie is niet nodig.
function metGewijzigdePin(entity, { index, gepind }) {
  const reacties = JSON.parse(entity.reactiesJson || "[]");
  if (!Number.isInteger(index) || index < 0 || index >= reacties.length) {
    const fout = new Error("Reactie niet gevonden");
    fout.code = "REACTIE_NIET_GEVONDEN";
    throw fout;
  }
  if (gepind && !reacties[index].gepind) {
    const aantalGepind = reacties.filter(r => r.gepind).length;
    if (aantalGepind >= 2) {
      const fout = new Error("Maximaal 2 berichten tegelijk te pinnen, unpin er eerst één");
      fout.code = "MAX_GEPIND";
      throw fout;
    }
  }
  reacties[index] = { ...reacties[index], gepind: !!gepind };
  return JSON.stringify(reacties);
}

function toSollicitatieDto(entity) {
  return {
    id: entity.rowKey,
    vacatureId: entity.vacatureId,
    vacatureTitel: entity.vacatureTitel,
    voornaam: entity.voornaam,
    achternaam: entity.achternaam,
    email: entity.email,
    telefoon: entity.telefoon,
    motivatie: entity.motivatie,
    cvNaam: entity.cvNaam,
    cvOorspronkelijkeNaam: entity.cvOorspronkelijkeNaam,
    motivatiebriefNaam: entity.motivatiebriefNaam,
    motivatiebriefOorspronkelijkeNaam: entity.motivatiebriefOorspronkelijkeNaam,
    extraBijlage1Naam: entity.extraBijlage1Naam || "",
    extraBijlage1OorspronkelijkeNaam: entity.extraBijlage1OorspronkelijkeNaam || "",
    extraBijlage2Naam: entity.extraBijlage2Naam || "",
    extraBijlage2OorspronkelijkeNaam: entity.extraBijlage2OorspronkelijkeNaam || "",
    status: entity.status,
    statusHistory: JSON.parse(entity.statusHistoryJson || "[]"),
    notities: entity.notities || "",
    handmatigToegevoegdDoor: entity.handmatigToegevoegdDoor || "",
    toestemmingGegevenOp: entity.toestemmingGegevenOp || "",
    gelezenOp: entity.gelezenOp || "",
    reacties: JSON.parse(entity.reactiesJson || "[]"),
    ingediendOp: entity.ingediendOp,
    // Optioneel, door HR in te vullen (datum, geen tijd) zodra een gesprek
    // gepland is — puur informatief, geen koppeling met de status zelf.
    eersteGesprekOp: entity.eersteGesprekOp || "",
    tweedeGesprekOp: entity.tweedeGesprekOp || ""
  };
}

// Tijdstip van de laatste statuswijziging (of, als die er nog niet is
// geweest, het moment van indienen) — bepaalt voor EXIT_STATUSSEN de
// AVG-bewaartermijn (zie api/shared/instellingenTable.js). Werkt op de
// DTO-vorm (statusHistory als array), niet op de ruwe entity.
function laatsteWijzigingTijdstip(dto) {
  const history = dto.statusHistory || [];
  if (history.length > 0) return history[history.length - 1].timestamp;
  return dto.ingediendOp;
}

function isWeekendDag(datum) {
  const dag = datum.getDay();
  return dag === 0 || dag === 6;
}

// Telt het aantal werkdagen (ma-vr) tussen 2 tijdstippen. Feestdagen tellen
// bewust mee als gewone werkdag (niet overgeslagen) — bekende, geaccepteerde
// beperking, zie FEATURES-BACKLOG.md.
function werkdagenTussen(vanafIso, totIso) {
  const cursor = new Date(vanafIso);
  cursor.setHours(0, 0, 0, 0);
  const eind = new Date(totIso);
  eind.setHours(0, 0, 0, 0);
  let werkdagen = 0;
  while (cursor < eind) {
    cursor.setDate(cursor.getDate() + 1);
    if (!isWeekendDag(cursor)) werkdagen++;
  }
  return werkdagen;
}

// Hoeveel werkdagen wacht deze sollicitatie al op een reactie van de
// leidinggevende sinds de status voor het laatst naar "beoordelen" is
// gezet? Geeft null als de status niet (meer) "beoordelen" is, of als er
// al een reactie van een afdelingshoofd is binnengekomen sinds dat moment.
// Werkt op de ruwe Table-entity (BeoordelenTick heeft geen DTO nodig,
// scheelt onnodig heen-en-weer parsen). De clientkant (kaartkleur in
// beheer/sollicitaties, tijdsindicatie in
// afdelingshoofd/sollicitaties) herhaalt dezelfde berekening op de
// DTO-vorm (al geparste arrays i.p.v. JSON-strings) — bewust gedupliceerd,
// zelfde patroon als formatteerDatum().
function werkdagenWachtendOpBeoordeling(entity) {
  if (entity.status !== "beoordelen") return null;

  const history = JSON.parse(entity.statusHistoryJson || "[]");
  const beoordelenSinds = [...history].reverse().find(entry => entry.to === "beoordelen");
  if (!beoordelenSinds) return null;

  const reacties = JSON.parse(entity.reactiesJson || "[]");
  const afdelingshoofdHeeftGereageerd = reacties.some(
    reactie => reactie.rol === "afdelingshoofd" && reactie.timestamp > beoordelenSinds.timestamp
  );
  if (afdelingshoofdHeeftGereageerd) return null;

  return werkdagenTussen(beoordelenSinds.timestamp, new Date().toISOString());
}

// Afdelingshoofden lezen mee ("inlezen op een kandidaat"), maar krijgen
// niet HR's interne notities en niet wie dit eventueel handmatig heeft
// toegevoegd te zien — dat is bewust HR-only, los van de afdelingsscope.
// reacties (de chatlog met HR) blijft wel staan: dat is juist voor HR én
// het afdelingshoofd zelf bedoeld.
function toSollicitatieDtoVoorAfdelingshoofd(entity) {
  const dto = toSollicitatieDto(entity);
  delete dto.notities;
  delete dto.handmatigToegevoegdDoor;
  return dto;
}

// Centrale whitelist voor het ?veld=-queryparameter van de bijlage-
// downloadendpoints (SollicitatieBijlage, AfdelingshoofdBijlage) — zo
// staat de koppeling tussen een veldnaam en de bijbehorende entity-
// kolommen maar op 1 plek (Groep 4 stap C, 16 dec).
const BIJLAGE_VELDEN = {
  cv: { naam: "cvNaam", oorspronkelijkeNaam: "cvOorspronkelijkeNaam" },
  motivatiebrief: { naam: "motivatiebriefNaam", oorspronkelijkeNaam: "motivatiebriefOorspronkelijkeNaam" },
  extraBijlage1: { naam: "extraBijlage1Naam", oorspronkelijkeNaam: "extraBijlage1OorspronkelijkeNaam" },
  extraBijlage2: { naam: "extraBijlage2Naam", oorspronkelijkeNaam: "extraBijlage2OorspronkelijkeNaam" }
};

function bijlageVoorVeld(entity, veld) {
  const mapping = BIJLAGE_VELDEN[veld] || BIJLAGE_VELDEN.cv;
  return {
    blobNaam: entity[mapping.naam] || "",
    oorspronkelijkeNaam: entity[mapping.oorspronkelijkeNaam] || ""
  };
}

module.exports = {
  PARTITION_KEY,
  ALLOWED_STATUSSEN,
  BORD_FASES,
  ON_HOLD_STATUS,
  EXIT_STATUSSEN,
  BIJLAGE_VELDEN,
  getSollicitatiesTableClient,
  toEntity,
  toSollicitatieDto,
  toSollicitatieDtoVoorAfdelingshoofd,
  bijlageVoorVeld,
  metNieuweStatusHistory,
  metNieuweReactie,
  metGewijzigdePin,
  laatsteWijzigingTijdstip,
  werkdagenTussen,
  werkdagenWachtendOpBeoordeling
};
