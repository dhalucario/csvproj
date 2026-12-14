import { json, type RequestEvent, type RequestHandler } from '@sveltejs/kit';
import { StoreError } from './store';

/** Wraps a handler: returns its value as JSON and maps `StoreError` to `{ error }` responses. */
export function api(fn: (event: RequestEvent) => unknown): RequestHandler {
	return async (event) => {
		try {
			const result = await fn(event);
			if (result instanceof Response) return result;
			return result === undefined ? new Response(null, { status: 204 }) : json(result);
		} catch (e) {
			if (e instanceof StoreError) return json({ error: e.message }, { status: e.status });
			throw e;
		}
	};
}

/** Reads a JSON request body, or throws a 400. */
export async function body(event: RequestEvent): Promise<unknown> {
	try {
		return await event.request.json();
	} catch {
		throw new StoreError(400, 'Request body must be valid JSON');
	}
}

export function param(event: RequestEvent, name: string): string {
	const v = (event.params as Record<string, string | undefined>)[name];
	if (!v) throw new StoreError(400, `Missing ${name}`);
	return v;
}
