import { api } from '#lib/api';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const a = api(fetch);
	const [projects, rules] = await Promise.all([a.projects.list(), a.rules.list()]);
	return { projects, ruleCount: rules.length };
};
