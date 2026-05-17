/**
 * Shared structural types used by both API and Web.
 */

export type ID = number;
export type ULID = string;

export interface Money {
  amount: string;   // string to avoid float drift; e.g. "12.34"
  currency: string; // ISO 4217, e.g. "USD"
}

export interface PageQuery {
  page?: number;
  pageSize?: number;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export type WorkspaceRole = 'owner' | 'operator';
