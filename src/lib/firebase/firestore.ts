
import { getFirestore, type Firestore } from 'firebase/firestore';
import { app } from './app'; // Import the initialized app

const db: Firestore = getFirestore(app);

export { db };
