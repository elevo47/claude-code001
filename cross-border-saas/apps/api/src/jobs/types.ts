/**
 * Catalog of async job types. Adding a new type here is the only place
 * other than the handler registry where you should declare it.
 */
export const JOB_TYPES = [
  'product.publish',
  'product.unpublish',
  'order.purchase',
  'shipment.create',
  'shipment.sync',
  'fulfillment.sync_to_platform',
  'shop.token_refresh',
] as const;

export type JobType = (typeof JOB_TYPES)[number];

export interface JobContext {
  jobId: number;
  workspaceId: number | null;
  jobType: JobType;
  refId: number | null;
  payload: unknown;
  attempt: number;
}

export type JobHandler = (ctx: JobContext) => Promise<void>;
