import type { Rule } from '#lib/engine/types';
import type { CreateProjectInput, Project, UpdateProjectInput } from '#lib/projects';

type Fetch = typeof fetch;

async function call<T>(f: Fetch, url: string, init?: RequestInit): Promise<T> {
	const res = await f(url, {
		...init,
		headers: init?.body ? { 'content-type': 'application/json' } : undefined
	});
	if (!res.ok) {
		let message = `${res.status} ${res.statusText}`;
		try {
			message = ((await res.json()) as { error?: string }).error ?? message;
		} catch {
			/* not JSON */
		}
		throw new Error(message);
	}
	if (res.status === 204) return undefined as T;
	const type = res.headers.get('content-type') ?? '';
	return (type.includes('json') ? res.json() : res.text()) as Promise<T>;
}

const send = (method: string, body?: unknown): RequestInit => ({
	method,
	body: body === undefined ? undefined : JSON.stringify(body)
});

/** Typed client for /api. Pass SvelteKit's `fetch` inside `load` functions. */
export function api(f: Fetch = fetch) {
	return {
		rules: {
			list: () => call<Rule[]>(f, '/api/rules'),
			create: (rule: Omit<Rule, 'id'> & { id?: string }) =>
				call<Rule>(f, '/api/rules', send('POST', rule)),
			update: (rule: Rule) =>
				call<Rule>(f, `/api/rules/${encodeURIComponent(rule.id)}`, send('PUT', rule)),
			remove: (id: string) => call<void>(f, `/api/rules/${encodeURIComponent(id)}`, send('DELETE')),
			reorder: (ids: string[]) => call<Rule[]>(f, '/api/rules/order', send('PUT', { ids })),
			reset: () => call<Rule[]>(f, '/api/rules/reset', send('POST'))
		},
		projects: {
			list: () => call<Project[]>(f, '/api/projects'),
			get: (id: string) => call<Project>(f, `/api/projects/${encodeURIComponent(id)}`),
			create: (input: CreateProjectInput) => call<Project>(f, '/api/projects', send('POST', input)),
			update: (id: string, patch: UpdateProjectInput) =>
				call<Project>(f, `/api/projects/${encodeURIComponent(id)}`, send('PATCH', patch)),
			remove: (id: string) =>
				call<void>(f, `/api/projects/${encodeURIComponent(id)}`, send('DELETE')),
			source: (id: string) => call<string>(f, `/api/projects/${encodeURIComponent(id)}/source`)
		}
	};
}
