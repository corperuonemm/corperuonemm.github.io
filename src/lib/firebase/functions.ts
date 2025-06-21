
import { getFunctions } from 'firebase/functions';
import { app } from './app';

// It's good practice to specify the region, especially for onCall functions.
// 'us-central1' is a common default. Change if your functions are deployed elsewhere.
const functions = getFunctions(app, 'us-central1');

export { functions };
