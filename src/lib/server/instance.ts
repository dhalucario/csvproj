import path from 'node:path';
import { createStore } from './store';

/** Data directory; override with CSVPROJ_DATA_DIR. Defaults to `./data` next to where the app runs. */
export const dataDir = process.env.CSVPROJ_DATA_DIR ?? path.resolve('data');

export const store = createStore(dataDir);
