// CÓDIGO FINAL CORREGIDO - Reemplaza TODO tu index.js con esto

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
          `File not found, could not delete from Storage: ${url}. ` +
          `It might have been deleted already.`,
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
 * Deletes documents from a collection in batches.
 * @param {string} collectionPath The path of the collection to delete.
 * @param {number} batchSize The number of documents to delete per batch.
 * @param {object} options Optional parameters.
 */
// ESTA ES LA LÍNEA 49 QUE FUE CORREGIDA (dividida en varias líneas)
const deleteCollectionByPath = async (
    collectionPath,
    batchSize,
    options = {},
) => {
  const collectionRef = db.collection(collectionPath);
  const query = collectionRef.orderBy("__name__").limit(batchSize);

  return new Promise((resolve, reject) => {
    deleteQueryBatch(query, resolve, reject, options);
  });
};

/**
 * Recursively deletes a query batch.
 * @param {FirebaseFirestore.Query} query The query to delete.
 * @param {Function} resolve Promise resolve function.
 * @param {Function} reject Promise reject function.
 * @param {object} options Optional parameters.
 */
async function deleteQueryBatch(query, resolve, reject, options) {
  try {
    const snapshot = await query.get();

    if (snapshot.size === 0) {
      return resolve();
    }

    const batch = db.batch();
    for (const doc of snapshot.docs) {
      if (options.onDocDelete) {
        await options.onDocDelete(doc);
      }
      batch.delete(doc.ref);
    }
    await batch.commit();

    process.nextTick(() => {
      deleteQueryBatch(query, resolve, reject, options);
    });
  } catch (error) {
    reject(error);
  }
}

exports.recursivelyDeleteCondominio = functions.runWith({
  timeoutSeconds: 540,
  memory: "1GB",
}).https.onCall(async (data, context) => {
  // --- CORRECTED PERMISSION CHECK ---
  if (!context.auth) {
    throw new functions.https.HttpsError(
        "unauthenticated",
        "La función solo puede ser llamada por un usuario autenticado.",
    );
  }

  // Fetch the user's role from Firestore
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
  
  // Check if the user's role is 'gerente'
  if (userRole !== "gerente") {
    throw new functions.https.HttpsError(
        "permission-denied",
        "Solo los gerentes pueden realizar esta acción.",
    );
  }
  // --- END OF CORRECTION ---

  const condominioId = data.condominioId;
  if (!condominioId || typeof condominioId !== "string") {
    throw new functions.https.HttpsError(
        "invalid-argument",
        "Se debe proporcionar un \"condominioId\" válido.",
    );
  }

  functions.logger.info(
      `Iniciando borrado del condominio "${condominioId}" ` +
      `por el gerente ${context.auth.uid}.`,
  );

  const condominioPath = `condominios/${condominioId}`;
  const condominioDocRef = db.doc(condominioPath);

  try {
    const condominioSnap = await condominioDocRef.get();
    if (condominioSnap.exists) {
      const condominioData = condominioSnap.data();
      if (condominioData.logoReciboUrl) {
        await deleteFileFromUrl(condominioData.logoReciboUrl, functions.logger);
      }
    }
  } catch (e) {
    functions.logger.error(
        `Could not fetch main condo doc to delete logo: ${e}`,
    );
  }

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
          if (deptoData.url_foto_lectura_actual) {
            await deleteFileFromUrl(
                deptoData.url_foto_lectura_actual, functions.logger,
            );
          }
          if (deptoData.url_foto_lectura_anterior) {
            await deleteFileFromUrl(
                deptoData.url_foto_lectura_anterior, functions.logger,
            );
          }
        },
      });
    }
    await deleteCollectionByPath(torresPath, 500);
    await deleteCollectionByPath(`${etapaPath}/garitas`, 500);
    await deleteCollectionByPath(`${etapaPath}/areas_comunes`, 500);
  }
  await deleteCollectionByPath(etapasPath, 500);

  const topLevelSubcollections = [
    "Agua",
    "conceptos_gasto",
    "configuracion",
    "alquileres_sum",
  ];

  for (const subcollection of topLevelSubcollections) {
    const subcollectionPath = `${condominioPath}/${subcollection}`;
    await deleteCollectionByPath(subcollectionPath, 500);
  }

  await condominioDocRef.delete();

  functions.logger.info(
      `Borrado completo del condominio "${condominioId}" finalizado.`,
  );

  return {
    success: true,
    message: `Condominio "${condominioId}" y sus datos han sido eliminados.`,
  };
});
