import type { CreateProjectInput } from '#lib/projects';
import { api, body } from '#lib/server/api';
import { store } from '#lib/server/instance';

/** GET /api/projects → all projects, most recently updated first. */
export const GET = api(() => store.projects.list());

/** POST /api/projects { name, csv, htmlColumns, delimiter? } → import a CSV as a new project. */
export const POST = api(async (event) => {
	const project = await store.projects.create((await body(event)) as CreateProjectInput);
	return new Response(JSON.stringify(project), {
		status: 201,
		headers: { 'content-type': 'application/json' }
	});
});
