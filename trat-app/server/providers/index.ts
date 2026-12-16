// Every platform the agent can propose actions for. Adding one here is the only way to widen the allow-list.
import { mailerlite } from './mailerlite.ts';
import type { ProviderAdapter } from './types.ts';

export const ADAPTERS: Record<string, ProviderAdapter> = { mailerlite };
