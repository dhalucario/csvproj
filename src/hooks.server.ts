import { store } from '#lib/server/instance';

/** Runs once when the server starts: pick up default rules shipped since the library was created. */
export const init = async () => {
	const added = await store.rules.migrateDefaults();
	if (added.length) console.info(`[csvproj] added new default rules: ${added.join(', ')}`);
};
