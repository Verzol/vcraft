import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  CreatePaymentInput,
  CreatePaymentResult,
  IPaymentGateway,
  PaymentWebhookEvent,
  ProviderPaymentStatus,
  RefundInput,
  RefundResult,
} from './payment-gateway.interface';

/** Header a mock webhook must carry; real providers use HMAC signatures instead. */
export const MOCK_SIGNATURE_HEADER = 'x-mock-signature';
export const MOCK_SIGNATURE_VALUE = 'vcraft-dev';

/**
 * Development gateway: no network, no money. Lets order and quotation flows be built and tested
 * before ZaloPay is wired in. Simulate the provider calling back with:
 *
 *   POST /api/v1/payments/webhooks/mock
 *   x-mock-signature: vcraft-dev
 *   { "reference": "<payment_attempts.reference>", "status": "SUCCEEDED", "amount": "450000" }
 *
 * (the webhook route belongs to the order module, UC-31). Refunds always succeed, except when the
 * reason contains "FAIL", which lets you exercise the refund retry path (UC-33).
 */
@Injectable()
export class MockPaymentGateway implements IPaymentGateway {
  readonly provider = 'mock';
  private readonly logger = new Logger(MockPaymentGateway.name);

  constructor(private readonly config: ConfigService) {}

  async createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    const returnUrl = new URL(
      input.returnUrl,
      this.config.get('PUBLIC_WEB_URL', 'http://localhost:3000'),
    );
    returnUrl.searchParams.set('mockPayment', input.reference);
    this.logger.log(`Mock payment ${input.reference} for ${input.amount} VND`);
    return {
      payUrl: returnUrl.toString(),
      providerRef: `MOCK-${input.reference}`,
    };
  }

  async parseWebhook(
    body: unknown,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<PaymentWebhookEvent | null> {
    if (headers[MOCK_SIGNATURE_HEADER] !== MOCK_SIGNATURE_VALUE) return null;
    const payload = body as {
      reference?: string;
      status?: string;
      amount?: string | number;
    };
    if (!payload?.reference || !payload.status || payload.amount === undefined) return null;
    if (!['SUCCEEDED', 'FAILED', 'EXPIRED'].includes(payload.status)) return null;
    return {
      reference: payload.reference,
      status: payload.status as PaymentWebhookEvent['status'],
      amount: BigInt(payload.amount),
      providerRef: `MOCK-${payload.reference}`,
      acknowledgement: { ok: true },
    };
  }

  async queryStatus(): Promise<ProviderPaymentStatus> {
    return 'PENDING';
  }

  async refund(input: RefundInput): Promise<RefundResult> {
    if (input.reason.includes('FAIL')) {
      return { state: 'FAILED', error: 'Mock refund failure requested' };
    }
    return {
      state: 'SUCCEEDED',
      providerRef: `MOCK-REFUND-${input.idempotencyKey}`,
    };
  }
}
