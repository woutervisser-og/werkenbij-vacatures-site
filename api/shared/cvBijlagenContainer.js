const { BlobServiceClient } = require("@azure/storage-blob");

const CONNECTION_STRING = process.env.AZURE_STORAGE_CONNECTION_STRING;
const CONTAINER_NAME = "sollicitatie-bijlagen";

// CV's en motivatiebrieven, in tegenstelling tot de mediabibliotheek NIET
// publiek leesbaar: alleen op te vragen via de (beveiligde)
// SollicitatieBijlage-Function.
const TOEGESTANE_EXTENSIES = {
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
};

// De maximale bestandsgrootte zat hier vroeger als vaste constante (5MB).
// Sinds de Instellingen-tabel is dit door HR zelf instelbaar via
// beheer/instellingen (zie api/shared/instellingenTable.js,
// maxBestandsgrootteMb), CvUpload leest die waarde nu rechtstreeks.

let containerClientPromise;

function getCvBijlagenContainerClient() {
  if (!containerClientPromise) {
    containerClientPromise = (async () => {
      const serviceClient = BlobServiceClient.fromConnectionString(CONNECTION_STRING);
      const containerClient = serviceClient.getContainerClient(CONTAINER_NAME);
      await containerClient.createIfNotExists(); // geen "access"-optie: private
      return containerClient;
    })().catch(error => {
      // Niet een mislukte poging permanent laten "vastzitten" voor de
      // levensduur van deze Function-instance, zie mediaContainer.js.
      containerClientPromise = null;
      throw error;
    });
  }
  return containerClientPromise;
}

module.exports = { getCvBijlagenContainerClient, TOEGESTANE_EXTENSIES };
