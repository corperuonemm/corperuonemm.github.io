
import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { firebaseConfig } from './config';

let app: FirebaseApp;

try {
  app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
} catch (error: any) {
  console.error(
    '\n--- FIREBASE APP INITIALIZATION FAILED ---\n' +
    'An error occurred during Firebase app initialization in `src/lib/firebase/app.ts` using config from `src/lib/firebase/config.ts`.\n' +
    'This could mean the configuration values are incorrect, your Firebase project settings need adjustment (e.g., authorized domains, API key restrictions), or the Firebase services are temporarily unavailable.\n\n' +
    `Firebase Error Code: ${error.code || 'N/A'}\n` +
    `Firebase Error Message: ${error.message || 'No specific message provided by Firebase SDK.'}\n\n` +
    'Configuration Snippet Used (from `src/lib/firebase/config.ts`):\n' +
    `  - apiKey: "${firebaseConfig.apiKey ? firebaseConfig.apiKey.substring(0, 6) + '...' + firebaseConfig.apiKey.slice(-4) : 'NOT SET'}" (partially masked)\n` +
    `  - authDomain: "${firebaseConfig.authDomain || 'NOT SET or Empty'}"\n` +
    `  - projectId: "${firebaseConfig.projectId || 'NOT SET or Empty'}"\n\n` +
    'Troubleshooting Steps:\n' +
    '1. VERIFY CONFIG VALUES in `src/lib/firebase/config.ts`.\n' +
    '2. ENABLE FIREBASE SERVICES in your Firebase project (Authentication, Firestore, Storage).\n' +
    '3. CHECK API KEY RESTRICTIONS in Google Cloud Console.\n' +
    '4. AUTHORIZED DOMAINS in Firebase Authentication settings.\n\n' +
    'Original error stack trace will follow this message if available.'
  );
  console.error('Original Firebase error details:', error);
  throw error;
}

export { app };
