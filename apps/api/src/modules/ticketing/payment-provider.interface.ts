import type { TicketPaymentStatus } from '@street-fut/shared';

export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');

export interface PaymentCheckoutRequest {
  tournamentId: string;
  tierId: string;
  priceCents: number;
  currency: string;
  holderEmail: string | null;
  requestedStatus?: Exclude<TicketPaymentStatus, 'CANCELLED'>;
  paymentReference?: string | null;
}

export interface PaymentCheckoutResult {
  provider: string;
  paymentStatus: Exclude<TicketPaymentStatus, 'CANCELLED'>;
  paymentReference: string | null;
}

export interface PaymentProvider {
  readonly name: string;
  resolvePayment(
    request: PaymentCheckoutRequest,
  ): Promise<PaymentCheckoutResult>;
}

/**
 * Default zero-dependency provider supporting free tickets and pay-at-gate reservations.
 * Swap with Stripe / PayTech adapter later without changing TicketingService.
 */
export class FreeAndGatePaymentProvider implements PaymentProvider {
  readonly name = 'free_gate';

  async resolvePayment(
    request: PaymentCheckoutRequest,
  ): Promise<PaymentCheckoutResult> {
    if (request.priceCents === 0) {
      return {
        provider: this.name,
        paymentStatus: request.requestedStatus ?? 'FREE',
        paymentReference: request.paymentReference ?? null,
      };
    }

    return {
      provider: this.name,
      paymentStatus: request.requestedStatus ?? 'PAY_AT_GATE',
      paymentReference: request.paymentReference ?? null,
    };
  }
}
