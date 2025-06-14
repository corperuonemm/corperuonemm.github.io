// src/lib/firebase.ts
// This file now acts as a re-exporter from the new modular structure
// to maintain compatibility with existing imports like '@/lib/firebase'.
// All individual Firebase services (app, auth, db, storage) should be
// imported from their respective files within the src/lib/firebase/ directory
// or from src/lib/firebase/index.ts.

export * from './firebase/index';
