import type { Handler } from '../queue';

/**
 * Job handler registry: kind -> handler. The integrator fills this with the pipeline stages
 * (discover, capture, analyze, score, publish, recrawl). Only kinds listed here are claimed.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const handlers: Record<string, Handler<any>> = {};
