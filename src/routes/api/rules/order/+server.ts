import { api, body } from '#lib/server/api';
import { store } from '#lib/server/instance';

/** PUT /api/rules/order  { "ids": [...] } → set the global execution order. */
export const PUT = api(async (e) => {
	const b = (await body(e)) as { ids?: unknown } | null;
	return store.rules.reorder(b?.ids);
});
