
import { getAuth, type Auth } from 'firebase/auth';
import { app } from './app'; // Import the initialized app

const auth: Auth = getAuth(app);

export { auth };
