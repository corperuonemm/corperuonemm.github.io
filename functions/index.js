
const functions = require("firebase-functions");
const admin = require("firebase-admin");

// Initialize Firebase Admin SDK
admin.initializeApp();
const db = admin.firestore();
const storage = admin.storage().bucket(); // Get default storage bucket

/**
 * Deletes a file from Firebase Storage from a download URL.
 * @param {string} url The download URL of the file.
 * @param {FirebaseFunctions.logger} logger The functions logger.
 */
const deleteFileFromUrl = async (url, logger) => {
  if (!url || !url.startsWith("https://firebasestorage.googleapis.com/")) {
    // Not a valid Firebase Storage URL, ignore.
    return;
  }
  try {
    // Extract the file path from the URL
    // Example URL: https://firebasestorage.googleapis.com/v0/b/YOUR_BUCKET/o/condominios%2F...%2Fimage.jpg?alt=media&token=...
    const decodedUrl = decodeURIComponent(url);
    // Path is after '/o/' and before '?alt=media'
    const filePath = decodedUrl.substring(
      decodedUrl.indexOf('/o/') + 3,
      decodedUrl.indexOf('?alt=media'),
    );
    
    const file = storage.file(filePath);
    await file.delete();
    logger.info(`Successfully deleted file: ${filePath}`);
  } catch (error) {
    if (error.code === 404) {
      logger.warn(`File not found, could not delete from Storage: ${url}. It might have been deleted already.`);
    } else {
      logger.error(`Error deleting file from Storage for URL ${url}:`, error);
      // We don't re-throw, to allow the deletion process to continue
    }
  }
};


/**
 * Deletes documents from a collection in batches.
 * @param {string} collectionPath The path of the collection to delete.
 * @param {number} batchSize The number of documents to delete per batch.
 * @param {object} options Optional parameters.
 * @param {function(FirebaseFirestore.DocumentSnapshot): Promise<void>} options.onDocDelete A function to run for each document before it's deleted.
 */
const deleteCollectionByPath = async (collectionPath, batchSize, options = {}) => {
  const collectionRef = db.collection(collectionPath);
  const query = collectionRef.orderBy('__name__').limit(batchSize);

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

    // When there are no documents left, we are done
    if (snapshot.size === 0) {
      return resolve();
    }

    // Delete documents in a batch
    const batch = db.batch();
    for (const doc of snapshot.docs) {
      if (options.onDocDelete) {
        // Await the custom function for each doc
        await options.onDocDelete(doc);
      }
      batch.delete(doc.ref);
    }
    await batch.commit();

    // Recurse on the next process tick, to avoid
    // hitting stack size limits for large collections
    process.nextTick(() => {
      deleteQueryBatch(query, resolve, reject, options);
    });
  } catch (error) {
    reject(error);
  }
}

exports.recursivelyDeleteCondominio = functions.runWith({
  timeoutSeconds: 540,
  memory: '1GB',
}).https.onCall(async (data, context) => {
  // 1. Security Check: Ensure user is authenticated and is a 'gerente'
  if (!context.auth || context.auth.token.role !== 'gerente') {
    functions.logger.error(
        `Permission denied. User ${context.auth.uid} with role ` +
        `'${context.auth.token.role}' attempted to delete a condominio.`);
    throw new functions.https.HttpsError(
        'permission-denied',
        'Solo los gerentes pueden realizar esta acción.',
    );
  }

  const condominioId = data.condominioId;
  if (!condominioId || typeof condominioId !== 'string') {
    throw new functions.https.HttpsError(
        'invalid-argument',
        'Se debe proporcionar un "condominioId" válido.',
    );
  }

  functions.logger.info(
      `Iniciando borrado recursivo del condominio '${condominioId}' ` +
      `por el gerente ${context.auth.uid}.`,
  );

  const condominioPath = `condominios/${condominioId}`;
  const condominioDocRef = db.doc(condominioPath);

  // 2. Delete main condo logo before anything else
  try {
      const condominioSnap = await condominioDocRef.get();
      if (condominioSnap.exists) {
          const condominioData = condominioSnap.data();
          if (condominioData.logoReciboUrl) {
              await deleteFileFromUrl(condominioData.logoReciboUrl, functions.logger);
          }
      }
  } catch (e) {
      functions.logger.error(`Could not fetch main condo doc to delete logo: ${e}`);
  }


  // 3. Recursively delete nested subcollections (etapas -> torres -> departamentos with images)
  const etapasPath = `${condominioPath}/etapas`;
  const etapasSnapshot = await db.collection(etapasPath).get();

  for (const etapaDoc of etapasSnapshot.docs) {
    const etapaPath = etapaDoc.ref.path;
    const torresPath = `${etapaPath}/torres`;
    const torresSnapshot = await db.collection(torresPath).get();

    for (const torreDoc of torresSnapshot.docs) {
      const torrePath = torreDoc.ref.path;
      const departamentosPath = `${torrePath}/departamentos`;

      // Delete 'departamentos' subcollection and associated images
      await deleteCollectionByPath(departamentosPath, 500, {
          onDocDelete: async (deptoDoc) => {
              const deptoData = deptoDoc.data();
              if (deptoData.url_foto_lectura_actual) {
                  await deleteFileFromUrl(deptoData.url_foto_lectura_actual, functions.logger);
              }
              if (deptoData.url_foto_lectura_anterior) {
                  await deleteFileFromUrl(deptoData.url_foto_lectura_anterior, functions.logger);
              }
          },
      });
    }
    // Delete 'torres', 'garitas', 'areas_comunes' subcollections inside each etapa
    await deleteCollectionByPath(torresPath, 500);
    await deleteCollectionByPath(`${etapaPath}/garitas`, 500);
    await deleteCollectionByPath(`${etapaPath}/areas_comunes`, 500);
  }
  // Delete the 'etapas' collection itself
  await deleteCollectionByPath(etapasPath, 500);

  // 4. Delete all other top-level subcollections
  const topLevelSubcollections = [
    'Agua',
    'conceptos_gasto',
    'configuracion',
    'alquileres_sum',
  ];

  for (const subcollection of topLevelSubcollections) {
    const subcollectionPath = `${condominioPath}/${subcollection}`;
    await deleteCollectionByPath(subcollectionPath, 500);
  }

  // 5. Finally, delete the main condominio document
  await condominioDocRef.delete();

  functions.logger.info(
      `Borrado completo del condominio '${condominioId}' finalizado exitosamente.`,
  );

  return {
    success: true,
    message: `Condominio '${condominioId}' y todos sus datos han sido eliminados.`,
  };
});
