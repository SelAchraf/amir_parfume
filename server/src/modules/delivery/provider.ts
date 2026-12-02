/**
 * Carrier integration seam (D-007). No carrier is chosen yet, so the only implementation is
 * manual: staff type the carrier name and tracking number when the parcel leaves. A Yalidine or
 * ZR Express provider can later implement the same interface (create the parcel, return its
 * tracking number) without touching the order flow.
 */
export type ShipmentInput = { carrierName?: string | null; trackingNumber?: string | null };
export type Shipment = { carrierName: string | null; trackingNumber: string | null };

export interface DeliveryProvider {
  readonly id: string;
  ship(order: { number: string; carrierName: string | null; trackingNumber: string | null }, input: ShipmentInput): Promise<Shipment>;
}

export const manualProvider: DeliveryProvider = {
  id: "manual",
  async ship(order, input) {
    return {
      carrierName: input.carrierName !== undefined ? input.carrierName : order.carrierName,
      trackingNumber: input.trackingNumber !== undefined ? input.trackingNumber : order.trackingNumber,
    };
  },
};

export const deliveryProvider = (): DeliveryProvider => manualProvider;
