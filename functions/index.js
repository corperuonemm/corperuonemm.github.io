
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

  return new Promise((resolve, reject) => {
    deleteQueryBatch(query, resolve).catch(reject);
  });
};

/**
 * Recursively deletes documents in a query batch.
 * @param {FirebaseFirestore.Query} query The query to delete.
 * @param {Function} resolve The promise resolve function.
 */
async function deleteQueryBatch(query, resolve) {
  const snapshot = await query.get();

  if (snapshot.size === 0) {
    resolve();
    return;
  }

  const batch = db.batch();
  snapshot.docs.forEach((doc) => {
    batch.delete(doc.ref);
  });

  await batch.commit();

  process.nextTick(() => {
    deleteQueryBatch(query, resolve);
  });
}

/**
 * Enhanced recursive deletion Cloud Function.
 */
exports.recursivelyDeleteCondominio = functions.runWith({
  timeoutSeconds: 540,
  memory: "1GB",
}).https.onCall(async (data, context) => {
  // --- PERMISSION CHECK ---
  if (!context.auth) {
    throw new functions.https.HttpsError(
        "unauthenticated",
        "Solo usuarios autenticados pueden llamar a esta función.",
    );
  }

  const userDocRef = db.collection("users").doc(context.auth.uid);
  let userRole;

  try {
    const userDoc = await userDocRef.get();

    if (!userDoc.exists) {
      throw new functions.https.HttpsError(
          "not-found",
          "Perfil de usuario no encontrado.",
      );
    }

    userRole = userDoc.data().role;
  } catch (e) {
    const errorMsg = `Could not fetch user role for UID ${context.auth.uid}`;
    functions.logger.error(errorMsg, e);

    throw new functions.https.HttpsError(
        "internal",
        "Error al verificar permisos.",
    );
  }

  if (userRole !== "gerente") {
    throw new functions.https.HttpsError(
        "permission-denied",
        "Solo los gerentes pueden ejecutar esta acción.",
    );
  }

  // --- END PERMISSION CHECK ---

  const condominioId = data.condominioId;

  if (!condominioId || typeof condominioId !== "string") {
    throw new functions.https.HttpsError(
        "invalid-argument",
        "Se debe proporcionar un 'condominioId' válido.",
    );
  }

  const logMsg =
    `Iniciando borrado recursivo de "${condominioId}" ` +
    `por el gerente ${context.auth.uid}.`;

  functions.logger.info(logMsg);

  // --- 1. DELETE ENTIRE STORAGE FOLDER FOR THIS CONDOMINIO ---
  const storagePrefix = `condominios/${condominioId}/`;

  try {
    await storage.deleteFiles({prefix: storagePrefix, force: true});

    functions.logger.info(
        `Archivos de Storage eliminados en: ${storagePrefix}`,
    );
  } catch (error) {
    const errorMsg =
      `Error al borrar en Storage para ${storagePrefix}. ` +
      "El proceso continuará.";
    functions.logger.error(errorMsg, error);
  }

  // --- 2. RECURSIVELY DELETE FIRESTORE DATA ---
  const condominioDocRef = db.doc(`condominios/${condominioId}`);

  const subcollections = await condominioDocRef.listCollections();

  for (const subcollection of subcollections) {
    const subcollectionPath = `${condominioDocRef.path}/${subcollection.id}`;

    functions.logger.info(`Eliminando subcolección: ${subcollectionPath}`);

    await deleteCollectionByPath(subcollectionPath, 500);
  }

  await condominioDocRef.delete();

  functions.logger.info(
      `Borrado completo de Firestore para "${condominioId}" finalizado.`,
  );

  return {
    success: true,
    message:
      `El condominio "${condominioId}" y todos sus datos ` +
      "han sido eliminados.",
  };
});


/**
 * Scheduled function that runs daily to update overdue receipts.
 */
exports.actualizarRecibosVencidosDiariamente = functions.pubsub
    .schedule("every day 03:00")
    .timeZone("America/Lima")
    .onRun(async (context) => {
      const functionLogPrefix = "actualizarRecibosVencidosDiariamente:";
      functions.logger.info(`${functionLogPrefix} Iniciando tarea programada.`);

      const ahora = admin.firestore.Timestamp.now();
      const recibosVencidosQuery = db
          .collectionGroup("recibos_historicos")
          .where("estado", "==", "Pendiente")
          .where("fechaVencimiento", "<", ahora);

      try {
        const snapshot = await recibosVencidosQuery.get();

        if (snapshot.empty) {
          functions.logger.info(
              `${functionLogPrefix} No se encontraron recibos vencidos.`,
          );
          return null;
        }

        const batch = db.batch();
        snapshot.forEach((doc) => {
          functions.logger.log(
              `${functionLogPrefix} Marcando ${doc.id} como 'Vencido'.`,
          );
          batch.update(doc.ref, {estado: "Vencido"});
        });

        await batch.commit();
        const successMsg =
        `${functionLogPrefix} Tarea completada. ${snapshot.size} recibos ` +
        "actualizados a 'Vencido'.";
        functions.logger.info(successMsg);
        return {success: true, updatedCount: snapshot.size};
      } catch (error) {
        functions.logger.error(
            `${functionLogPrefix} Error al actualizar:`, error,
        );
        throw new functions.https.HttpsError(
            "internal",
            "No se pudo completar la actualización de recibos.",
            error,
        );
      }
    });
