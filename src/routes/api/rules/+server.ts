import { api, body } from '#lib/server/api';
import { store } from '#lib/server/instance';

/** GET /api/rules → all rules in execution order. */
export const GET = api(() => store.rules.list());

/** POST /api/rules → append a rule (id optional). Returns 201 with the saved rule. */
export const POST = api(async (event) => {
	const rule = await store.rules.create(await body(event));
	return new Response(JSON.stringify(rule), {
		status: 201,
		headers: { 'content-type': 'application/json' }
	});
});
