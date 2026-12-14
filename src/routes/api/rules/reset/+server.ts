import { api } from '#lib/server/api';
import { store } from '#lib/server/instance';

/** POST /api/rules/reset → replace the whole library with the default rules. */
export const POST = api(() => store.rules.resetToDefaults());
