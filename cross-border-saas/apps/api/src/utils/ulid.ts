import { ulid } from 'ulid';

/**
 * ULID = lexicographically sortable, time-ordered, URL-safe.
 * 26 chars, fits perfectly in CHAR(26).
 */
export function newUid(): string {
  return ulid();
}
