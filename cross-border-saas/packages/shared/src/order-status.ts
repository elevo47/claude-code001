/**
 * Canonical order status state machine.
 *
 * PENDING -> PURCHASING -> PURCHASED -> SHIPPED -> IN_TRANSIT -> DELIVERED -> CLOSED
 *               |
 *               v
 *      PURCHASE_FAILED -> (manual intervention via ticket)
 */
export const ORDER_STATUSES = [
  'PENDING',
  'PURCHASING',
  'PURCHASED',
  'PURCHASE_FAILED',
  'SHIPPED',
  'IN_TRANSIT',
  'DELIVERED',
  'CLOSED',
  'CANCELED',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

/**
 * Allowed forward transitions. The application MUST reject any change
 * that isn't listed here.
 */
export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING: ['PURCHASING', 'CANCELED'],
  PURCHASING: ['PURCHASED', 'PURCHASE_FAILED', 'CANCELED'],
  PURCHASED: ['SHIPPED', 'CANCELED'],
  PURCHASE_FAILED: ['PURCHASING', 'CANCELED'],
  SHIPPED: ['IN_TRANSIT', 'DELIVERED'],
  IN_TRANSIT: ['DELIVERED'],
  DELIVERED: ['CLOSED'],
  CLOSED: [],
  CANCELED: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_TRANSITIONS[from].includes(to);
}

/**
 * Purchase order status (1688 push).
 */
export const PURCHASE_ORDER_STATUSES = [
  'pending',
  'submitted',
  'confirmed',
  'failed',
  'canceled',
] as const;
export type PurchaseOrderStatus = (typeof PURCHASE_ORDER_STATUSES)[number];

/**
 * Shipment status (carrier tracking).
 */
export const SHIPMENT_STATUSES = ['created', 'in_transit', 'delivered', 'exception'] as const;
export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];
