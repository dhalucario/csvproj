import { api } from '#lib/api';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, params }) => {
	const a = api(fetch);
	const [project, rules, source] = await Promise.all([
		a.projects.get(params.id),
		a.rules.list(),
		a.projects.source(params.id)
	]);
	return { project, rules, source };
};
