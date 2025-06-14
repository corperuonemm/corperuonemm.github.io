
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import { app } from './app'; // Import the initialized app

const storage: FirebaseStorage = getStorage(app);

export { storage };
