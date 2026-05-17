import type { JobHandler, JobType } from './types.js';

const handlers = new Map<JobType, JobHandler>();

export function registerHandler(type: JobType, handler: JobHandler): void {
  if (handlers.has(type)) {
    throw new Error(`Duplicate handler registration for job type: ${type}`);
  }
  handlers.set(type, handler);
}

export function getHandler(type: JobType): JobHandler | undefined {
  return handlers.get(type);
}

export function listRegistered(): JobType[] {
  return Array.from(handlers.keys());
}
