# Features-backlog — HR-portaal

Feature-audit van het huidige portaal (vacatures aanmaken met body-blokken,
publiceren, solliciteren, sollicitaties beheren), vanuit het perspectief van
een ervaren HR operations manager (het dagelijkse recruitmentproces) en een
recruitment marketeer (kandidaatervaring, conversie, inzicht). Dit document
somt op wat er **nog ontbreekt**, niets hiervan is al gebouwd. Er wordt in
deze ronde niets geïmplementeerd, alleen geïnventariseerd en geprioriteerd.

## Uitgangspunten

- Gebaseerd op de daadwerkelijke huidige staat van de code (API's,
  beheerportaal, publieke site), niet op aannames.
- MoSCoW-prioriteit: **Must** (mist nu echt, blokkeert dagelijks gebruik),
  **Should** (belangrijk, op afzienbare termijn), **Could** (waardevol,
  geen haast), **Won't (nu)** (bewust uitgesteld, wel genoemd voor later).
- Inschatting: **S** (paar uur), **M** (dagdeel tot een dag), **L** (meerdere
  dagen, vaak met een architectuur- of infrastructuurkeuze).
- Bekende, al eerder benoemde openstaande punten (zie `VOORTGANG.md` en
  `ARCHITECTUUR-HR-PORTAAL.md`) zijn hier opnieuw meegenomen en scherper
  geprioriteerd, in plaats van dubbel bijgehouden.

## 1. Sollicitatiebeheer (kandidatenstroom)

Het huidige overzicht (`/beheer/sollicitaties`) is 1 platte tabel:
naam, vacature, contact, datum, status-dropdown, bijlage-links. Geen
filter, geen zoekfunctie, geen paginering, en de motivatietekst is nergens
te lezen zonder los in de data te duiken.

| Feature | Wat ontbreekt nu | Prioriteit | Inschatting |
|---|---|---|---|
| ~~Doorklikken vanuit vacature naar bijbehorende sollicitaties~~ ✅ | Afgerond: aantal sollicitaties als link, filtert door naar `/beheer/sollicitaties.html?vacatureId=...` | Must | S |
| Filteren/zoeken in sollicitatie-overzicht (op vacature, status, naam, periode) | Geen enkel filter of zoekveld aanwezig, alles staat in 1 lange tabel | Must | S |
| ~~Bulk-export van sollicitaties (CSV/Excel)~~ ✅ | Afgerond: "Exporteren (CSV)"-knop, respecteert actieve filters (vacature/zoekterm), puntkomma-gescheiden voor Excel NL | Must | S |
| ~~PDF/Word-voorbeeld direct in het dossier~~ ✅ | Afgerond (8 dec), in beide dossierschermen (HR en leidinggevende). **PDF**: native browser-weergave in een `<iframe>` (`?weergave=inline` op de bijlage-endpoints, i.p.v. de downloaddialoog te forceren). **Word (.docx)**: client-side omgezet naar leesbare HTML met `mammoth.js` (vendored in `beheer/vendor/`, geen CDN, getest met een echt .docx-bestand). Bewust **geen** server-side conversie (Static Web Apps' managed Functions kunnen geen eigen software zoals LibreOffice draaien) en **geen** externe viewer zoals Office Online (zou het privé CV/motivatiebrief publiek bereikbaar moeten maken). Oud `.doc` blijft daarom download-only. Downloadknop blijft in alle gevallen gewoon beschikbaar, naast de voorvertoning | Must | M |
| ~~Interne notities per sollicitatie (bv. interviewaantekeningen, indruk collega)~~ ✅ | Afgerond: notitieveld (rich text) in het dossier, HR-only | Should | S |
| Bulk-acties (meerdere sollicitaties tegelijk van status wijzigen of verwijderen) | Status wijzigen/verwijderen kan nu alleen 1-voor-1 | Should | M |
| Paginering in het sollicitatie-overzicht | Alle sollicitaties worden in 1 keer geladen en getoond; wordt onwerkbaar bij groei | Should | S |
| Dubbele-sollicitatie-detectie (zelfde e-mailadres, zelfde/andere vacature) | Geen controle; een kandidaat kan ongemerkt meerdere keren solliciteren. **Herbevestigd door Iska** (meeting 3 dec): expliciet genoemd als dubbele check op zowel telefoonnummer als e-mailadres | Should | M |
| Labels/tags voor sollicitaties (bv. "referral", "intern doorverwezen", "senior") | Alleen de vaste statusreeks bestaat, geen vrije categorisering | Could | M |
| Beoordeling/score per sollicitant (bv. 1-5 sterren) | Geen scoreveld | Could | S |
| Kanban/pipeline-weergave (slepen tussen statussen) i.p.v. alleen een tabel | Status wijzigen kan alleen via een dropdown per rij | Could | L |
| Zelf-configureerbare kolommen in het sollicitatie-overzicht (beheren + toevoegen) | Alleen de vaste, hardcoded kolommen bestaan nu; "toevoegen" betekent in de praktijk een uitbreidbaar datamodel, niet alleen een ander UI-laagje. Genoemd door Iska. ~~Concrete eerste wens: kolom "Beoordelen" toevoegen~~ ✅ zie hieronder, de rest (zelf kolommen kunnen toevoegen) blijft open | Should | L |
| ~~"Beoordelen" als vaste fase in de pijplijn~~ ✅ | Afgerond (8 dec): een echte status in `BORD_FASES`, tussen "screening" en "eerste_gesprek" (bewust géén losse vlag of zijcategorie zoals "On hold" — Beoordelen is wél een plek in de volgorde). HR zet een kandidaat erop via de normale status-dropdown/drag, zichtbaar als kolom op het HR-bord en als statuswaarde op het leidinggevende-scherm. Zie categorie 4 (statusbolletje) en categorie 6 (mail-trigger) voor wat hierbovenop gebouwd is | Must | S |
| ~~Handmatig een sollicitatie toevoegen (knop in het beheerportaal)~~ ✅ | Afgerond: `/beheer/sollicitatie-toevoegen.html`, CV/motivatiebrief optioneel (in tegenstelling tot het publieke formulier) | Must | S |
| ~~Status "On hold" toevoegen~~ ✅ | Afgerond: geen bordkolom en geen exit-status, maar een derde categorie ertussenin, net als afgewezen/ingetrokken bereikbaar vanuit elke fase (eigen quick-actieknop + eigen "On hold"-tabblad), maar expliciet buiten `EXIT_STATUSSEN` gehouden zodat de bewaartermijn er niet op aanslaat | Must | S |
| ~~Statusbolletje + aantal dagen openstaand, zichtbaar voor Iska én leidinggevende~~ ✅ | Afgerond (8 dec), specifiek voor Beoordelen-kaarten/rijen: eerst een **volledige tegelkleur** op het HR-bord, plus een tijdsindicatie-tekst. Op het leidinggevende-scherm (platte tabel, geen kaarten) nog steeds een rij-kleur + een eigen kolom "Te beoordelen" ("Wacht X werkdagen op jouw reactie" / "Je hebt gereageerd"). **Op 14 dec is de HR-kant van de kleurcodering (tegelkleur + de generieke aging-kleurstip in lijst/dossier) weer verwijderd**: werd onnodig complex naast de ongelezen-badges (categorie 5); de tijdsindicatie-tekst zelf is gebleven, alleen zonder kleur. De leidinggevende-kant (rij-kleur) is bewust ongemoeid gelaten, dat is zijn eigen urgentiesignaal | Should | M |
| Bulk-beoordeling (meerdere sollicitaties tegelijk naar "Beoordelen" zetten) | Nog niet gebouwd. Blijft open; de mail-infrastructuur (zie categorie 6) is er wel al klaar voor — de verzamel-mail groepeert sowieso per leidinggevende, dus bulk-acties vanuit het overzicht zouden hier automatisch in meelopen zonder een aparte mail-variant nodig te hebben | ? | ? |

## 2. Vacaturebeheer

| Feature | Wat ontbreekt nu | Prioriteit | Inschatting |
|---|---|---|---|
| ~~Vacature dupliceren als snelkoppeling~~ ✅ | Afgerond: "Dupliceren"-knop in het overzicht, opent een vooringevulde, nog niet opgeslagen kopie (status altijd concept, titel met " (kopie)") | Must | S |
| Vaste keuzelijst voor afdeling/locatie i.p.v. vrije tekst | Nu vrije tekstvelden (bewust, zie `VOORTGANG.md`); risico op typo's/duplicaten ("Sales" vs. "sales") die filtering en rapportage bemoeilijken | Should | S |
| Zoekbalk in het vacature-overzicht (beheer) | Alleen een platte tabel, geen zoekfunctie; wordt onwerkbaar bij veel vacatures | Should | S |
| Preview van een vacature vóór publiceren | Er is een "concept"-status, maar geen rechtstreekse voorvertoning vanuit het beheerscherm zelf | Should | S |
| Bulk-acties op vacatures (meerdere tegelijk archiveren/publiceren) | Kan nu alleen 1-voor-1 | Could | S |
| Sluitingsdatum-herinnering (melding X dagen van tevoren aan HR) | De publieke sluitingsdatum-banner bestaat al voor kandidaten, maar HR krijgt zelf geen signaal | Could | S |
| Vacature-versiegeschiedenis (wie wijzigde wat, wanneer) | Geen audit-trail op vacatureniveau | Could | M |
| "Uitgelicht" vacature vastzetten bovenaan het overzicht | Volgorde is nu niet stuurbaar | Could | S |
| Interne vacatures (alleen zichtbaar voor ingelogde medewerkers, bv. interne doorstroom) | Bestaat niet; alle gepubliceerde vacatures zijn altijd publiek | Won't (nu) | M |

## 3. Publieke site / kandidaatervaring

| Feature | Wat ontbreekt nu | Prioriteit | Inschatting |
|---|---|---|---|
| Bevestigingsmail naar kandidaat na solliciteren | Kandidaat krijgt nu geen enkele bevestiging dat de sollicitatie is aangekomen. **Scope vastgesteld (3 dec)**: voor nu 1 generieke mail bij het indienen zelf ("je sollicitatie is binnengekomen, we nemen contact op"), geen statusafhankelijke varianten. Afzender `recruitment@ogcleanfuels.com` (zie categorie 6 voor de mail-infrastructuur). De daadwerkelijke tekst levert Wouter later aan, tot die tijd een placeholder-tekst | Must | S |
| Filteren/zoeken op de vacatures-pagina (afdeling, locatie, dienstverband) | `vacatures.html` toont alle vacatures onder elkaar, geen filter | Should | M |
| ~~Toestemmingsvinkje bij het sollicitatieformulier (AVG)~~ ✅ | Afgerond: verplichte consent-checkbox, zowel op het publieke formulier als bij handmatig toevoegen door HR | Must | S |
| Vacature delen (kopieer-link/social-knop) | Geen deelknop op de detailpagina | Could | S |
| ~~E-mail- en telefoonnummer-validatie in het sollicitatieformulier~~ ✅ | Afgerond: internationaal telefoonformaat (optionele landcode + 7-15 cijfers), client- én server-side, in alle 6 talen | Must | S |
| Landcode-dropdown bij het telefoonnummerveld | Nieuw, uit meeting Iska (3 dec). Nu een vrij tekstveld met een optionele "+" ervoor; een dropdown zou het makkelijker maken om het juiste land te kiezen, vooral relevant omdat dit formulier in meerdere landen gebruikt wordt | Should | S |
| "Vergelijkbare vacatures" onderaan een detailpagina | Geen suggesties, kandidaat moet zelf terug naar het overzicht | Could | M |
| Job-alert (e-mail bij nieuwe vacature in gekozen categorie) | Bestaat niet | Could | L |
| ~~Vindbaarheid voor crawlers (zoekmachines én LLM's)~~ ✅ | Afgerond (8 dec): `scripts/generate-vacatures/generate.js` genereert nu ook `sitemap.xml` (alle vacature- en algemene pagina's, per taal, met hreflang-alternates) en `robots.txt` (verwijst naar de sitemap), bij elke deploy opnieuw — zelfde build-artefact-status als de gegenereerde vacaturepagina's zelf, dus niet in git getrackt. **Blijft open**: `vacatures.html` (het overzicht) rendert de vacature-kaarten en de links naar de detailpagina's nog altijd client-side (`fetch()` + `innerHTML`); een crawler die geen JavaScript uitvoert (zoals veel LLM-crawlers) ziet die pagina dus nog steeds leeg — de sitemap is hiervoor het vangnet, maar lost dit niet bij de bron op. Groter werk, apart te plannen | Should | S (sitemap, gedaan) / M (overzicht server-side, open) |

## 4. Rapportage & inzicht

| Feature | Wat ontbreekt nu | Prioriteit | Inschatting |
|---|---|---|---|
| Dashboard: aantal sollicitaties per vacature, doorlooptijd per status | Geen enkel overzicht/rapportage-scherm, alleen de ruwe tabellen | Should | M |
| Bron-tracking (UTM-parameters vastleggen bij sollicitatie) | Sollicitatiedata bevat geen herkomst; sluit niet aan op de manier waarop bronnen elders al gemeten worden (GA4/Looker Studio) | Should | M |
| Exportformaat afgestemd op Looker Studio/Data Studio (vaste, brede CSV met alle kolommen) | De eventuele bulk-export (zie categorie 1) is nu nog niet ontworpen met een BI-tool als afnemer in gedachten | Could | S |
| Conversieoverzicht: paginabezoek vacature → sollicitatie | Geen koppeling tussen sitebezoek en sollicitatie-uitkomst | Could | M |
| LinkedIn-kliks naar een vacature meten | Genoemd door Iska. Dit is vermoedelijk al op te lossen met UTM-parameters op de LinkedIn-links + GA4, zonder sitewijziging, zodra bron-tracking (hierboven) staat. Geen apart bouwpunt, eerder een procesafspraak | Should | — |
| Homepage/feed specifiek voor Iska | Nieuw, uit meeting Iska (3 dec): een eigen startscherm met een feed/overzicht, i.p.v. direct de vacature- of sollicitatietabel. Expliciet genoemd dat dit **eerst goed ontworpen moet worden**, geen snelle bouw. Nog volledig open: wat moet erin (nieuwe sollicitaties? statusbolletjes-overzicht? eigen KPI's?) | ? | L (ontwerp + bouw) |

## 5. Rollen & rechten

| Feature | Wat ontbreekt nu | Prioriteit | Inschatting |
|---|---|---|---|
| ~~Onderscheid tussen rollen (bv. recruiter volledig vs. hiring manager alleen inzien/reageren op eigen afdeling)~~ ✅ | Afgerond: eigen rol "afdelingshoofd" via een 2e Entra-groep, server-side gescoped op de eigen afdeling(en) (fail closed), met een eigen `/afdelingshoofd`-scherm: inzien + reageren, geen statuswijziging. 2-richtingen chatlog met HR, los van HR's interne notities | ~~Must~~ | ~~L~~ |
| ~~HR-instelbare drempelwaarden (geen code-wijziging meer nodig)~~ ✅ | Afgerond (14 dec): nieuw scherm `beheer/instellingen`, gekoppeld aan een nieuwe `Instellingen`-tabel. Instelbaar: werkdagendrempel "Beoordelen" (herinneringsmail), AVG-bewaartermijn, max. bestandsgrootte CV/motivatiebrief-upload. De 2 aging-kleurdrempels die hier aanvankelijk ook bij zaten zijn dezelfde dag weer verwijderd, samen met de kleurcodering zelf (zie categorie 1). Overige kandidaten (afdelingen/locaties/talen-lijsten, mailteksten) bewust **niet** meegenomen: raken validatie/i18n/paginagenerator resp. vragen een mini-template-editor, apart te plannen | Must | M |
| ~~"Nieuw"-label hernoemd naar "Ongelezen" + nieuw "Ongelezen reactie"-signaal~~ ✅ | Afgerond (14 dec): het woord "Nieuw" werd zowel gebruikt voor de bordkolom (status, nieuwe sollicitant) als voor het label "dossier nog niet geopend" — verwarrend. Hernoemd naar "Ongelezen" (opvallender gestyled dan voorheen), plus een nieuw 2e signaal "Ongelezen reactie": zichtbaar als het dossier al eerder geopend is, maar de leidinggevende daarna heeft gereageerd. `gelezenOp` wordt hiervoor nu bij élke keer openen bijgewerkt (was: alleen de allereerste keer) | Must | S |
| Audit-log (wie wijzigde welke vacature/sollicitatie, wanneer) | Geen enkele wijzigingshistorie | Could | M |
| Eigenaar/recruiter toewijzen aan een vacature | Geen "verantwoordelijke"-veld | Could | S |
| ~~Exportfunctie op dossierniveau weghalen bij leidinggevende~~ ✅ | Afgerond: knop, de print-only-kop en de click-handler verwijderd uit `afdelingshoofd/dossier.html` | Must | S |
| ~~Bericht kunnen pinnen in de HR↔leidinggevende-chat~~ ✅ | Afgerond: maximaal 2 tegelijk gepinde berichten per dossier (server-side afgedwongen), zichtbaar voor beide kanten in een eigen paneeltje boven de chat, zowel HR als leidinggevende kunnen pinnen/unpinnen | Must | S |
| ~~Voorbeeld-prompts/snelle-antwoorden voor de leidinggevende in de chat~~ ✅ | Afgerond: 5 kant-en-klare reactiezinnen (uitnodigen/niet verder/nog vragen/prioriteit/overleg nodig) als klikbare knoppen boven het tekstveld in `afdelingshoofd/dossier.html`; vullen het tekstveld, versturen niet automatisch. Vaste lijst voor nu, op 1 plek in de code aan te passen | Could | S |
| Gebruiksvriendelijke weergave bij 20+ reacties op 1 vacature (i.p.v. een platte lijst) | Nieuw, uit meeting Iska (3 dec). **Hangt samen met een grotere, nog niet beantwoorde vraag**: moet een leidinggevende alle kandidaten voor zijn/haar afdeling zien, of alleen een voorselectie die Iska maakt? Dat raakt de kern van de huidige department-scoping (nu: alles binnen de afdeling, fail-closed). Iska wil hier eerst over sparren vóór dit uitgewerkt wordt — **niet bouwen voordat dat gesprek heeft plaatsgevonden** | ? | ? (eerst scherp krijgen, dan pas inschatten) |

## 6. Communicatie & notificaties

**Mail-infrastructuur, besloten (3 dec)**: verzenden via Microsoft Graph
Mail.Send, als afzender `recruitment@ogcleanfuels.com`. Dit wordt een
gedeelde mailbox (niet Iska's persoonlijke postvak): eigen postvak-
geschiedenis, met een forward (+ bewaren van een kopie) naar Iska's
eigen mailbox, zodat alleen de forward hoeft te veranderen als de
contactpersoon ooit wisselt. Dit ontgrendelt in 1 keer de "Beoordelen"-
mail-trigger, de 9-dagen-herinnering, de bevestigingsmail hieronder, én
de tag-in-chat-feature uit een eerdere ronde (nog steeds on hold).

**Nog te doen, buiten de code om** (niet iets wat ik zelf kan uitvoeren):
1. ~~De gedeelde mailbox `recruitment@ogcleanfuels.com` aanmaken~~ ✅ Afgerond door IT-partner (4 dec).
2. Iska "Full Access" geven op die mailbox, plus een forwarding-regel
   (forward + kopie bewaren) naar haar eigen postvak instellen (Exchange
   admin center → Mailboxes → recruitment@ → Mail flow settings). Nog
   niet bevestigd of dit al is gedaan.
3. ~~`Mail.Send`-permissie toevoegen + admin consent~~ ✅ Afgerond door
   IT-partner (4 dec). **Let op, door IT-partner zelf gemeld**: deze
   permissie staat nu tenant-breed, de app mag hiermee namens elke
   mailbox mail versturen totdat stap 4 is uitgevoerd.
4. ~~`Mail.Send`-permissie beperken tot alléén `recruitment@ogcleanfuels.com`~~
   ✅ Afgerond door IT-partner (8 dec), via "RBAC for Applications", zoals
   besloten op 4 dec (de oudere "Application Access Policy" is door
   Microsoft zelf als legacy gemarkeerd). IT-partner bevestigt dat de app
   nu alleen nog bij `recruitment@ogcleanfuels.com` kan.
5. ~~Azure Application Setting `MAIL_AFZENDER` zetten op
   `recruitment@ogcleanfuels.com`~~ ✅ Afgerond door Wouter (8 dec), via
   Omgevingsvariabelen (niet "Configuratie", die is in de nieuwere Azure-
   portal apart verplaatst). `verstuurMail()` is hiermee actief: de
   bevestigingsmail bij een nieuwe sollicitatie (PR #106) verstuurt nu
   echt. **Getest door Wouter (8 dec)**: proefsollicitatie ingediend,
   bevestigingsmail is aangekomen.
6. **Nieuw, nog te doen**: Azure Application Setting `SITE_URL` zetten op
   de volledige site-URL incl. `https://` (bijv. `https://werkenbij.ogcleanfuels.com`,
   zelfde domein als de bestaande GitHub Actions-variabele `SITE_URL` die al
   gebruikt wordt voor de tick-workflows, maar dan mét het `https://`-
   voorvoegsel). Gebruikt door `api/BeoordelenTick` om een klikbare link
   naar het dossier in de verzamel-mail te zetten. **Optioneel/dormant**:
   zonder deze setting verstuurt de mail nog steeds, alleen zonder link
   (kandidaatnaam als platte tekst) — zie `api/BeoordelenTick/index.js`.

Mail-infrastructuur is hiermee end-to-end gereed en getest (bevestigingsmail
+ Beoordelen-verzamelmail staan allebei echt te versturen), op 2 punten na:
punt 2 hierboven (forward naar Iska, nog niet bevestigd) en punt 6
hierboven (`SITE_URL`, optioneel voor klikbare links).

| Feature | Wat ontbreekt nu | Prioriteit | Inschatting |
|---|---|---|---|
| Interne e-mailnotificatie bij nieuwe sollicitatie | Al eerder bewust uitgesteld (zie `VOORTGANG.md`); HR moet nu zelf het portaal in de gaten houden | Must | S |
| Sjabloon-mail direct vanuit het portaal versturen naar een kandidaat | Contact met kandidaten verloopt nu volledig los van het portaal (eigen mailbox). **Ontwerp scherp (15 dec, input Iska + Wouter), bewust nog niet gestart**: (1) nieuw eigen beheerscherm/tab "E-mailsjablonen" waar HR zelf sjablonen aanmaakt/bewerkt (zelfde lijn als Instellingen: geen developer nodig per nieuw sjabloon) — voorbeeldscenario's: afwijzing, "meer tijd nodig i.v.m. groot aantal sollicitanten", "we zijn je niet vergeten"; (2) in het kandidaatdossier een actie "Stuur update naar kandidaat" die uit deze sjablonen laat kiezen; (3) sjablonen ondersteunen dynamische placeholders (voornaam, vacaturetitel, e.d.) zodat de mail persoonlijk aanvoelt i.p.v. een kale standaardtekst. **Bewust niet** nu met hardcoded sjablonen starten: dat zou weggegooid werk zijn zodra het sjablonen-beheerscherm er is | Should | L |
| Teams-notificatie bij nieuwe sollicitatie | Bestaat niet | Could | S |
| Eigen, eenvoudiger reply-adres voor kandidaatcommunicatie | Genoemd door Iska, exacte wens nog onduidelijk: gaat dit om een vast antwoordadres i.p.v. een persoonlijke mailbox, of om iets anders? **Even uitvragen voor dit scherp genoeg is om in te schatten** | ? | ? |
| ~~Mail-trigger naar leidinggevende zodra een sollicitatie op "Beoordelen" wordt gezet~~ ✅ | Afgerond (8 dec): **géén losse mail per statuswijziging** (zou bij bulk of snel-achter-elkaar acties tot een stortvloed aan mails leiden), maar een periodieke verzamel-mail. Nieuwe `api/BeoordelenTick` (zelfde "geen echte timer-triggers"-patroon als SollicitatiesTick/VacaturesTick, aangeroepen door `.github/workflows/beoordelen-tick.yml`), groepeert per leidinggevende (iedereen gekoppeld aan de afdeling krijgt de mail), markeert verzonden kandidaten zodat ze niet dubbel gemeld worden. **Nog niet op een schedule**: eerst handmatig met `proefdraai=true` verifiëren (zelfde voorzichtige aanpak als destijds bij de AVG-opschoning), daarna de uurlijkse cron activeren | Should | M |
| ~~Automatische herinneringsmail naar leidinggevende na 9 werkdagen zonder reactie~~ ✅ | Afgerond (8 dec), zelfde `api/BeoordelenTick` als hierboven. **Besloten**: telt vanaf het moment dat de status naar "beoordelen" is gezet (niet vanaf indienen), in echte werkdagen (weekenden overgeslagen, feestdagen bewust genegeerd — bekende, geaccepteerde beperking). Drempel (standaard 9 werkdagen) sinds 14 dec door HR zelf instelbaar via `beheer/instellingen` (geen code-wijziging meer nodig), wordt ook gebruikt voor de tegel-/rijkleur hierboven (zelfde mechanisme, 2 uitingen) | Should | M |

## 7. Compliance (AVG/privacy)

| Feature | Wat ontbreekt nu | Prioriteit | Inschatting |
|---|---|---|---|
| ~~Bewaartermijn + automatische verwijdering van oude sollicitaties/CV's~~ ✅ | Afgerond: standaard 6 maanden (183 dagen) na de laatste statuswijziging, juridisch goedgekeurde termijn uit de Duitse Datenschutzerklärung, overgenomen als standaard voor alle landen. Wekelijkse automatische opruiming na een handmatig geverifieerde proefdraai. Sinds 14 dec door HR zelf instelbaar via `beheer/instellingen`; **let op**: moet dan wel overeenkomen met de termijn in de privacyverklaring richting kandidaten | Must | M |
| ~~Toestemmingsvinkje bij solliciteren~~ ✅ | Zie categorie 3, hier als AVG-vereiste afgevinkt | Must | S |
| Kandidaat kan zelf verzoek indienen tot verwijdering ("recht op vergetelheid") | Geen self-service mogelijkheid; nu alleen mogelijk als HR handmatig verwijdert na een verzoek per mail | Should | M |

## 8. Externe kanaal-integraties

Allemaal genoemd door Iska. Dit zijn qua aard andere trajecten dan de rest
van deze backlog: afhankelijk van wat externe partijen (LinkedIn, Indeed,
PowerUs) aan hun kant toestaan, niet alleen van onze eigen bouwtijd.

| Feature | Wat ontbreekt nu | Prioriteit | Inschatting |
|---|---|---|---|
| LinkedIn-koppeling: sollicitanten automatisch in dit systeem krijgen | Bestaat niet. **Let op**: LinkedIn's publieke API's ondersteunen dit niet zomaar; het soort koppeling dat Iska bedoelt (binnenkomende sollicitaties) loopt normaliter via LinkedIn's Talent Solutions/"Apply Connect"-programma, wat een los commercieel partnerschap met LinkedIn is, geen kwestie van een API-key aanvragen. Eerst uitzoeken of OG daar toegang toe heeft/kan krijgen, vóór dit als bouwwerk wordt ingepland | Could | L (en mogelijk niet puur een bouwkwestie) |
| Indeed- en PowerUs-koppeling: vacature daarheen, reacties terug | Bestaat niet. Zelfde soort afhankelijkheid als LinkedIn: moet uitgezocht worden of deze partijen een geschikte API/feed aanbieden (vaak wel haalbaarder dan LinkedIn, Indeed heeft een bekende XML-feed-aanpak voor vacatures) | Could | L |
| ~~Terugvaloptie als een koppeling niet lukt: zelf sollicitaties toevoegen~~ ✅ | Afgerond, zie categorie 1 "Handmatig een sollicitatie toevoegen" | Must | S |
| Export vanuit Iska/HR optimaliseren voor overdracht naar het onboarding-/personeelssysteem na aanname | Nieuw, uit meeting Iska (3 dec). Expliciet **"dit komt later"**, nog niet oppakken. Eerst navragen bij Drieuwes (collega die het HR-/onboardingsysteem na aanname ontwikkelt) hoe hij de data aangeleverd wil hebben, voordat dit wordt ingeschat | Won't (nu) | ? |

## Kort overzicht: wat is al goed geregeld

Om scope-verwarring te voorkomen: content-beheer (body-blokken, media-
bibliotheek, header foto/video), publiceren/plannen/sluiten op datum,
sollicitatiestatussen, en de basis-authenticatie (Entra ID, tenant- en
groep-restrictie) zijn al gebouwd en werken. Deze backlog gaat uitsluitend
over wat daar nog naast zou moeten komen.
