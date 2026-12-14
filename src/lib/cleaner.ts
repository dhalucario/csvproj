import { createCleaner, type Cleaner } from '#lib/engine/index';

let instance: Cleaner | undefined;

/** The browser-side cleaner (needs `document`, so created lazily, never during SSR). */
export function getCleaner(): Cleaner {
	return (instance ??= createCleaner(document));
}
