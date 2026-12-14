import { api, param } from '#lib/server/api';
import { store } from '#lib/server/instance';

/** GET /api/projects/:id/source → the original CSV, exactly as imported. */
export const GET = api(
	async (e) =>
		new Response(await store.projects.readSource(param(e, 'id')), {
			headers: { 'content-type': 'text/csv; charset=utf-8' }
		})
);
