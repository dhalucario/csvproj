import { api, body, param } from '#lib/server/api';
import { store } from '#lib/server/instance';

export const GET = api((e) => store.rules.get(param(e, 'id')));

/** PUT /api/rules/:id → replace the rule, keeping its position. */
export const PUT = api(async (e) => store.rules.update(param(e, 'id'), await body(e)));

export const DELETE = api((e) => store.rules.remove(param(e, 'id')));
