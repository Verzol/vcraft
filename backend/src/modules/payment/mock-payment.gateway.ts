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
 * (the webhook route belongs to the order module, UC-31). The pay URL opens the dev page
 * `/dev/mock-pay` on the web app, which sends that webhook for you. Results it received are
 * remembered in memory so `queryStatus` answers like a real gateway would (lost on restart).
 * Refunds always succeed, except when the reason contains "FAIL", which lets you exercise the
 * refund retry path (UC-33). Set MOCK_REFUND=fail (retries, then FAILED) or MOCK_REFUND=permanent
 * (FAILED at once) to see the refund banners on the order page.
 */
@Injectable()
export class MockPaymentGateway implements IPaymentGateway {
  readonly provider = 'mock';
  private readonly logger = new Logger(MockPaymentGateway.name);
  private readonly results = new Map<string, ProviderPaymentStatus>();

  constructor(private readonly config: ConfigService) {}

  async createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    const web = this.config.get<string>('PUBLIC_WEB_URL', 'http://localhost:3000');
    const payUrl = new URL('/dev/mock-pay', web);
    payUrl.searchParams.set('reference', input.reference);
    payUrl.searchParams.set('amount', input.amount.toString());
    payUrl.searchParams.set('return', input.returnUrl);
    this.logger.log(`Mock payment ${input.reference} for ${input.amount} VND`);
    return {
      payUrl: payUrl.toString(),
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
    this.results.set(payload.reference, payload.status as ProviderPaymentStatus);
    return {
      reference: payload.reference,
      status: payload.status as PaymentWebhookEvent['status'],
      amount: BigInt(payload.amount),
      providerRef: `MOCK-${payload.reference}`,
      acknowledgement: { ok: true },
    };
  }

  async queryStatus(reference: string): Promise<ProviderPaymentStatus> {
    return this.results.get(reference) ?? 'PENDING';
  }

  async refund(input: RefundInput): Promise<RefundResult> {
    const mode = this.config.get<string>('MOCK_REFUND');
    if (input.reason.includes('FAIL') || mode === 'fail' || mode === 'permanent') {
      return {
        state: 'FAILED',
        error: 'Mock refund failure requested',
        permanent: mode === 'permanent',
      };
    }
    return {
      state: 'SUCCEEDED',
      providerRef: `MOCK-REFUND-${input.idempotencyKey}`,
    };
  }

  /** Refunds are answered at once, so an earlier one is either done or never reached the mock. */
  async queryRefund(providerRef: string): Promise<RefundResult['state']> {
    return providerRef.startsWith('MOCK-REFUND-') ? 'SUCCEEDED' : 'FAILED';
  }
}
