
const functions = require("firebase-functions");
const admin = require("firebase-admin");

admin.initializeApp();
const db = admin.firestore();
const storage = admin.storage().bucket();

/**
 * Deletes all documents from a collection in batches.
 * @param {string} collectionPath The path of the collection to delete.
 * @param {number} batchSize The number of documents to delete per batch.
 */
const deleteCollectionByPath = async (collectionPath, batchSize) => {
  const collectionRef = db.collection(collectionPath);
  const query = collectionRef.orderBy("__name__").limit(batchSize);

  let snapshot = await query.get();

  while (snapshot.size > 0) {
    const batch = db.batch();
    snapshot.docs.forEach((doc) => {
      batch.delete(doc.ref);
    });

    await batch.commit();
    snapshot = await query.get();
  }
};


exports.recursivelyDeleteCondominio = functions.runWith({
  timeoutSeconds: 540,
  memory: "1GB",
}).https.onCall(async (data, context) => {
  // --- PERMISSION CHECK ---
  if (!context.auth) {
    throw new functions.https.HttpsError(
      "unauthenticated",
      "La función solo puede ser llamada por un usuario autenticado.",
    );
  }

  const userDocRef = db.collection("users").doc(context.auth.uid);
  let userRole;
  try {
    const userDoc = await userDocRef.get();
    if (!userDoc.exists) {
      throw new functions.https.HttpsError(
        "not-found", "No se encontró el perfil de usuario.",
      );
    }
    userRole = userDoc.data().role;
  } catch (e) {
    const msg = `Could not fetch user role for UID ${context.auth.uid}`;
    functions.logger.error(msg, e);
    throw new functions.https.HttpsError(
      "internal", "Error al verificar permisos de usuario.",
    );
  }

  if (userRole !== "gerente") {
    throw new functions.https.HttpsError(
      "permission-denied", "Solo los gerentes pueden realizar esta acción.",
    );
  }
  // --- END PERMISSION CHECK ---

  const condominioId = data.condominioId;
  if (!condominioId || typeof condominioId !== "string") {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "Se debe proporcionar un \"condominioId\" válido.",
    );
  }

  const logMsg = `Iniciando borrado de "${condominioId}" por ` +
                 `el gerente ${context.auth.uid}.`;
  functions.logger.info(logMsg);

  // --- 1. DELETE ENTIRE STORAGE FOLDER FOR THIS CONDOMINIO ---
  const storagePrefix = `condominios/${condominioId}/`;
  try {
    await storage.deleteFiles({ prefix: storagePrefix });
    functions.logger.info(
      `Se eliminaron todos los archivos de Storage en la ruta: ${storagePrefix}`,
    );
  } catch (error) {
    functions.logger.error(
      `Error al eliminar archivos de Storage para el prefijo ${storagePrefix}. ` +
      "El proceso continuará con el borrado de Firestore.",
      error,
    );
    // We don't re-throw here because the folder might not exist,
    // and we still want to delete the Firestore data.
  }

  // --- 2. RECURSIVELY DELETE FIRESTORE DATA ---
  const condominioPath = `condominios/${condominioId}`;
  const condominioDocRef = db.doc(condominioPath);

  // Delete nested collections
  const etapasPath = `${condominioPath}/etapas`;
  const etapasSnapshot = await db.collection(etapasPath).get();

  for (const etapaDoc of etapasSnapshot.docs) {
    const etapaPath = etapaDoc.ref.path;
    const torresPath = `${etapaPath}/torres`;
    const torresSnapshot = await db.collection(torresPath).get();

    for (const torreDoc of torresSnapshot.docs) {
      const torrePath = torreDoc.ref.path;
      const departamentosPath = `${torrePath}/departamentos`;
      await deleteCollectionByPath(departamentosPath, 500);
    }
    await deleteCollectionByPath(torresPath, 500);
    await deleteCollectionByPath(`${etapaPath}/garitas`, 500);
    await deleteCollectionByPath(`${etapaPath}/areas_comunes`, 500);
  }
  await deleteCollectionByPath(etapasPath, 500);

  // Delete top-level subcollections
  const topLevelSubcollections = [
    "Agua", "conceptos_gasto", "configuracion", "alquileres_sum",
  ];
  for (const subcollection of topLevelSubcollections) {
    await deleteCollectionByPath(`${condominioPath}/${subcollection}`, 500);
  }

  // Finally, delete the main condominio document
  await condominioDocRef.delete();

  functions.logger.info(`Borrado completo de "${condominioId}" finalizado.`);

  return {
    success: true,
    message: `Condominio "${condominioId}" y todos sus datos ` +
             `(incluyendo archivos) han sido eliminados.`,
  };
});
