
const functions = require("firebase-functions");
const admin = require("firebase-admin");

// Initialize Firebase Admin SDK
admin.initializeApp();
const db = admin.firestore();

/**
 * Deletes documents from a collection in batches.
 * @param {string} collectionPath The path of the collection to delete.
 * @param {number} batchSize The number of documents to delete per batch.
 */
const deleteCollectionByPath = async (collectionPath, batchSize) => {
  const collectionRef = db.collection(collectionPath);
  const query = collectionRef.orderBy('__name__').limit(batchSize);

  return new Promise((resolve, reject) => {
    deleteQueryBatch(query, resolve, reject);
  });
};

/**
 * Recursively deletes a query batch.
 * @param {FirebaseFirestore.Query} query The query to delete.
 * @param {Function} resolve Promise resolve function.
 * @param {Function} reject Promise reject function.
 */
async function deleteQueryBatch(query, resolve, reject) {
  try {
    const snapshot = await query.get();

    // When there are no documents left, we are done
    if (snapshot.size === 0) {
      return resolve();
    }

    // Delete documents in a batch
    const batch = db.batch();
    snapshot.docs.forEach((doc) => {
      batch.delete(doc.ref);
    });
    await batch.commit();

    // Recurse on the next process tick, to avoid
    // hitting stack size limits for large collections
    process.nextTick(() => {
      deleteQueryBatch(query, resolve, reject);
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

  // 2. Recursively delete nested subcollections (etapas -> torres -> departamentos)
  const etapasPath = `${condominioPath}/etapas`;
  const etapasSnapshot = await db.collection(etapasPath).get();
  for (const etapaDoc of etapasSnapshot.docs) {
    const etapaPath = etapaDoc.ref.path;
    const torresPath = `${etapaPath}/torres`;
    const torresSnapshot = await db.collection(torresPath).get();

    for (const torreDoc of torresSnapshot.docs) {
      const torrePath = torreDoc.ref.path;
      // Delete 'departamentos' subcollection inside each torre
      await deleteCollectionByPath(`${torrePath}/departamentos`, 500);
    }
    // Delete 'torres', 'garitas', 'areas_comunes' subcollections inside each etapa
    await deleteCollectionByPath(torresPath, 500);
    await deleteCollectionByPath(`${etapaPath}/garitas`, 500);
    await deleteCollectionByPath(`${etapaPath}/areas_comunes`, 500);
  }
  // Delete the 'etapas' collection itself
  await deleteCollectionByPath(etapasPath, 500);

  // 3. Delete all other top-level subcollections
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

  // 4. Finally, delete the main condominio document
  await db.doc(condominioPath).delete();

  functions.logger.info(
      `Borrado completo del condominio '${condominioId}' finalizado exitosamente.`,
  );

  return {
    success: true,
    message: `Condominio '${condominioId}' y todos sus datos han sido eliminados.`,
  };
});
