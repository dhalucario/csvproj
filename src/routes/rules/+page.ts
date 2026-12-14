import { api } from '#lib/api';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => ({ rules: await api(fetch).rules.list() });
