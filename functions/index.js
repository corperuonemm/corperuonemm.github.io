// CÓDIGO FINAL CON LÓGICA DE BORRADO DE IMÁGENES Y COLECCIONES MEJORADA
const functions = require("firebase-functions");
const admin = require("firebase-admin");

admin.initializeApp();
const db = admin.firestore();
const storage = admin.storage().bucket();

/**
 * Deletes a file from Firebase Storage from a download URL.
 * @param {string} url The download URL of the file.
 * @param {FirebaseFunctions.logger} logger The functions logger.
 */
const deleteFileFromUrl = async (url, logger) => {
  if (!url || !url.startsWith("https://firebasestorage.googleapis.com/")) {
    return;
  }
  try {
    const decodedUrl = decodeURIComponent(url);
    const filePath = decodedUrl.substring(
        decodedUrl.indexOf("/o/") + 3,
        decodedUrl.indexOf("?alt=media"),
    );

    const file = storage.file(filePath);
    await file.delete();
    logger.info(`Successfully deleted file: ${filePath}`);
  } catch (error) {
    if (error.code === 404) {
      logger.warn(
          `File not found, could not delete from Storage: ${url}. It might have been deleted already.`,
      );
    } else {
      logger.error(
          `Error deleting file from Storage for URL ${url}:`,
          error,
      );
    }
  }
};

/**
 * Deletes documents from a collection in batches, with an optional callback for each document.
 * @param {string} collectionPath The path of the collection to delete.
 * @param {number} batchSize The number of documents to delete per batch.
 * @param {object} options Optional parameters.
 * @param {Function} options.onDocDelete An async function to run on each document before it's deleted.
 */
const deleteCollectionByPath = async (collectionPath, batchSize, options = {}) => {
  const collectionRef = db.collection(collectionPath);
  const query = collectionRef.orderBy('__name__').limit(batchSize);

  let snapshot = await query.get();

  while (snapshot.size > 0) {
    const batch = db.batch();
    const deletePromises = [];

    for (const doc of snapshot.docs) {
      // If there's a pre-delete hook (like deleting files), add its promise to an array
      if (options.onDocDelete) {
        deletePromises.push(options.onDocDelete(doc));
      }
      batch.delete(doc.ref);
    }

    // Wait for all file deletions in this batch to complete
    await Promise.all(deletePromises);
    // Then, commit the batch deletion of Firestore documents
    await batch.commit();

    // Get the next batch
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
      throw new functions.https.HttpsError("not-found", "No se encontró el perfil de usuario.");
    }
    userRole = userDoc.data().role;
  } catch (e) {
    functions.logger.error(`Could not fetch user role for UID ${context.auth.uid}`, e);
    throw new functions.https.HttpsError("internal", "Error al verificar permisos de usuario.");
  }

  if (userRole !== "gerente") {
    throw new functions.https.HttpsError("permission-denied", "Solo los gerentes pueden realizar esta acción.");
  }
  // --- END PERMISSION CHECK ---

  const condominioId = data.condominioId;
  if (!condominioId || typeof condominioId !== "string") {
    throw new functions.https.HttpsError("invalid-argument", "Se debe proporcionar un \"condominioId\" válido.");
  }

  functions.logger.info(`Iniciando borrado del condominio "${condominioId}" por el gerente ${context.auth.uid}.`);

  const condominioPath = `condominios/${condominioId}`;
  const condominioDocRef = db.doc(condominioPath);

  // 1. Delete logo from main condo doc
  try {
    const condominioSnap = await condominioDocRef.get();
    if (condominioSnap.exists()) {
      const condominioData = condominioSnap.data();
      if (condominioData.logoReciboUrl) {
        await deleteFileFromUrl(condominioData.logoReciboUrl, functions.logger);
      }
    }
  } catch (e) {
    functions.logger.error(`Could not fetch main condo doc to delete logo: ${e}`);
  }

  // 2. Recursively delete nested collections (etapas -> torres -> departamentos with images)
  const etapasPath = `${condominioPath}/etapas`;
  const etapasSnapshot = await db.collection(etapasPath).get();

  for (const etapaDoc of etapasSnapshot.docs) {
    const etapaPath = etapaDoc.ref.path;
    const torresPath = `${etapaPath}/torres`;
    const torresSnapshot = await db.collection(torresPath).get();

    for (const torreDoc of torresSnapshot.docs) {
      const torrePath = torreDoc.ref.path;
      const departamentosPath = `${torrePath}/departamentos`;

      await deleteCollectionByPath(departamentosPath, 500, {
        onDocDelete: async (deptoDoc) => {
          const deptoData = deptoDoc.data();
          const imagePromises = [];
          if (deptoData.url_foto_lectura_actual) {
            imagePromises.push(deleteFileFromUrl(deptoData.url_foto_lectura_actual, functions.logger));
          }
          if (deptoData.url_foto_lectura_anterior) {
            imagePromises.push(deleteFileFromUrl(deptoData.url_foto_lectura_anterior, functions.logger));
          }
          await Promise.all(imagePromises);
        },
      });
    }
    // After deleting sub-collections of torres, delete the torres themselves.
    await deleteCollectionByPath(torresPath, 500);

    // Delete other sub-collections of etapas.
    await deleteCollectionByPath(`${etapaPath}/garitas`, 500);
    await deleteCollectionByPath(`${etapaPath}/areas_comunes`, 500);
  }
  // After deleting sub-collections of etapas, delete the etapas themselves.
  await deleteCollectionByPath(etapasPath, 500);

  // 3. Delete top-level subcollections
  const topLevelSubcollections = ["Agua", "conceptos_gasto", "configuracion", "alquileres_sum"];
  for (const subcollection of topLevelSubcollections) {
    await deleteCollectionByPath(`${condominioPath}/${subcollection}`, 500);
  }

  // 4. Finally, delete the main condominio document
  await condominioDocRef.delete();

  functions.logger.info(`Borrado completo del condominio "${condominioId}" finalizado.`);

  return {
    success: true,
    message: `Condominio "${condominioId}" y todos sus datos han sido eliminados.`,
  };
});
