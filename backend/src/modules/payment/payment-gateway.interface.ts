/**
 * Port for payment providers (docs/design/architecture.md, pattern 5: Adapter / Strategy).
 * Order (UC-30..33) and quotation (UC-20/22) code depend only on this interface through
 * PAYMENT_GATEWAY; PAYMENT_DRIVER picks the implementation (mock now, ZaloPay sandbox in Phase 2).
 */
export type ProviderPaymentStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'EXPIRED';

export interface CreatePaymentInput {
  /** Our payment_attempts.reference; unique, sent to the provider as its transaction id. */
  reference: string;
  /** Amount in VND (no decimals). */
  amount: bigint;
  description: string;
  /** Where the provider sends the buyer back after paying. */
  returnUrl: string;
  expiresAt: Date;
}

export interface CreatePaymentResult {
  /** URL the buyer is redirected to. */
  payUrl: string;
  providerRef?: string;
}

/** Normalised webhook / IPN payload, produced only after the signature has been verified. */
export interface PaymentWebhookEvent {
  reference: string;
  status: Exclude<ProviderPaymentStatus, 'PENDING'>;
  amount: bigint;
  providerRef?: string;
  /** What the provider expects back in the HTTP response body. */
  acknowledgement: unknown;
}

export interface RefundInput {
  /** refunds.idempotency_key: retries of the same refund must reuse it. */
  idempotencyKey: string;
  paymentReference: string;
  amount: bigint;
  reason: string;
}

export interface RefundResult {
  state: 'SUCCEEDED' | 'PENDING' | 'FAILED';
  providerRef?: string;
  error?: string;
  /** The gateway will never accept this refund (e.g. the payment is not paid there): stop retrying. */
  permanent?: boolean;
}

export interface IPaymentGateway {
  readonly provider: string;
  /** Body to answer an unsigned or tampered webhook with (HTTP 200), when the provider expects one. */
  readonly webhookRejection?: unknown;
  createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult>;
  /** Verifies the signature and parses the body; returns null when the signature is invalid. */
  parseWebhook(
    body: unknown,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<PaymentWebhookEvent | null>;
  queryStatus(reference: string): Promise<ProviderPaymentStatus>;
  refund(input: RefundInput): Promise<RefundResult>;
  /** State of a refund sent before, by the `providerRef` its first call returned (UC-33 BR-11). */
  queryRefund(providerRef: string): Promise<RefundResult['state']>;
}

export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');
