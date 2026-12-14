import { api, body, param } from '#lib/server/api';
import { store } from '#lib/server/instance';

export const GET = api((e) => store.projects.get(param(e, 'id')));

/** PATCH /api/projects/:id { name?, htmlColumns?, disabledRuleIds? } */
export const PATCH = api(async (e) => store.projects.update(param(e, 'id'), (await body(e)) ?? {}));

export const DELETE = api((e) => store.projects.remove(param(e, 'id')));
