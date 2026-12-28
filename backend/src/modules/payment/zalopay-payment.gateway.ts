import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import {
  CreatePaymentInput,
  CreatePaymentResult,
  IPaymentGateway,
  PaymentWebhookEvent,
  ProviderPaymentStatus,
  RefundInput,
  RefundResult,
} from './payment-gateway.interface';

const TIMEOUT_MS = 10_000;

/** /query sub_return_code of an order nobody paid in time: -322 in the spec, -54 seen on the sandbox. */
const EXPIRED_CODES = [-322, -54];

/** yyMMdd in Vietnam time, the prefix ZaloPay expects on app_trans_id and m_refund_id. */
export function vnDatePrefix(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: '2-digit',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get('year')}${get('month')}${get('day')}`;
}

export const hmac = (key: string, input: string) =>
  createHmac('sha256', key).update(input).digest('hex');

/**
 * ZaloPay v2 sandbox adapter (BR-6, Alt-02). Our payment reference is used as `app_trans_id`, so it
 * must start with yyMMdd (Vietnam time) and stay within 40 characters (OrderPaymentService builds it).
 * MACs: create and query use key1, the callback is signed with key2.
 * ZALOPAY_REFUND_MODE=mock simulates only the refund, because the sandbox answers /refund with HTTP 403.
 */
@Injectable()
export class ZaloPayPaymentGateway implements IPaymentGateway {
  readonly provider = 'zalopay';
  /** ZaloPay reads `return_code` -1 as "MAC invalid, do not retry". */
  readonly webhookRejection = { return_code: -1, return_message: 'mac not equal' };
  private readonly logger = new Logger(ZaloPayPaymentGateway.name);

  constructor(private readonly config: ConfigService) {}

  private get appId() {
    return this.config.getOrThrow<string>('ZALOPAY_APP_ID');
  }
  private get key1() {
    return this.config.getOrThrow<string>('ZALOPAY_KEY1');
  }
  private get key2() {
    return this.config.getOrThrow<string>('ZALOPAY_KEY2');
  }
  private get endpoint() {
    return this.config.get<string>('ZALOPAY_ENDPOINT', 'https://sb-openapi.zalopay.vn/v2');
  }

  async createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    const web = this.config.get<string>('PUBLIC_WEB_URL', 'http://localhost:3000');
    const redirectUrl = new URL(input.returnUrl, web).toString();
    const body = {
      app_id: Number(this.appId),
      app_user: 'vcraft',
      app_trans_id: input.reference,
      app_time: Date.now(),
      amount: Number(input.amount),
      item: '[]',
      embed_data: JSON.stringify({ redirecturl: redirectUrl }),
      description: input.description,
      bank_code: '',
      redirect_url: redirectUrl,
      ...(this.config.get('ZALOPAY_CALLBACK_URL')
        ? { callback_url: this.config.get<string>('ZALOPAY_CALLBACK_URL') }
        : {}),
    };
    const mac = hmac(
      this.key1,
      [
        body.app_id,
        body.app_trans_id,
        body.app_user,
        body.amount,
        body.app_time,
        body.embed_data,
        body.item,
      ].join('|'),
    );
    const res = await this.post<{
      return_code: number;
      return_message?: string;
      sub_return_code?: number;
      order_url?: string;
      zp_trans_token?: string;
    }>('/create', { ...body, mac });
    if (res.return_code !== 1 || !res.order_url) {
      throw new Error(
        `ZaloPay create failed: ${res.return_code}/${res.sub_return_code} ${res.return_message ?? ''}`,
      );
    }
    return { payUrl: res.order_url, providerRef: res.zp_trans_token };
  }

  async parseWebhook(body: unknown): Promise<PaymentWebhookEvent | null> {
    const payload = body as { data?: unknown; mac?: unknown };
    if (typeof payload?.data !== 'string' || typeof payload.mac !== 'string') return null;
    if (!safeEqual(hmac(this.key2, payload.data), payload.mac)) return null;
    let data: { app_trans_id?: string; amount?: number; zp_trans_id?: number };
    try {
      data = JSON.parse(payload.data) as typeof data;
    } catch {
      return null;
    }
    if (!data.app_trans_id || data.amount === undefined) return null;
    // ZaloPay calls back only for successful payments.
    return {
      reference: data.app_trans_id,
      status: 'SUCCEEDED',
      amount: BigInt(data.amount),
      providerRef: data.zp_trans_id !== undefined ? String(data.zp_trans_id) : undefined,
      acknowledgement: { return_code: 1, return_message: 'success' },
    };
  }

  async queryStatus(reference: string): Promise<ProviderPaymentStatus> {
    const res = await this.query(reference);
    if (res.return_code === 1) return 'SUCCEEDED';
    // Checked before is_processing, which the sandbox leaves true on an expired order.
    if (res.return_code === 2 && EXPIRED_CODES.includes(res.sub_return_code ?? 0)) return 'EXPIRED';
    if (res.return_code === 3 || res.is_processing) return 'PENDING';
    if (res.return_code === 2) return 'FAILED';
    throw new Error(`ZaloPay query error ${res.return_code}: ${res.return_message ?? ''}`);
  }

  async refund(input: RefundInput): Promise<RefundResult> {
    const paid = await this.query(input.paymentReference);
    if (paid.return_code !== 1 || !paid.zp_trans_id) {
      return {
        state: 'FAILED',
        error: `Payment ${input.paymentReference} is not paid at ZaloPay`,
        permanent: paid.return_code === 2,
      };
    }
    // m_refund_id = yyMMdd_appid_<digits>; the digits come from the idempotency key so a retry on the
    // same day reuses it. RefundService checks /query_refund before sending again (UC-33 BR-11).
    const digits = BigInt(
      `0x${createHash('sha256').update(input.idempotencyKey).digest('hex').slice(0, 12)}`,
    )
      .toString()
      .slice(0, 12);
    if (this.config.get<string>('ZALOPAY_REFUND_MODE') === 'mock') {
      this.logger.warn(`Simulated refund of ${input.paymentReference}: no money moved at ZaloPay`);
      return { state: 'SUCCEEDED', providerRef: `MOCK-REFUND-${digits}` };
    }
    const body = {
      app_id: Number(this.appId),
      m_refund_id: `${vnDatePrefix()}_${this.appId}_${digits}`,
      zp_trans_id: String(paid.zp_trans_id),
      amount: Number(input.amount),
      timestamp: Date.now(),
      description: input.reason.slice(0, 100),
    };
    const mac = hmac(
      this.key1,
      [body.app_id, body.zp_trans_id, body.amount, body.description, body.timestamp].join('|'),
    );
    let res: { return_code: number; return_message?: string; refund_id?: number };
    try {
      res = await this.post('/refund', { ...body, mac });
    } catch (err) {
      // The request may have reached ZaloPay: keep its id so the next try looks it up first.
      return { state: 'PENDING', providerRef: body.m_refund_id, error: String(err) };
    }
    if (res.return_code === 1) return this.refundOutcome(body.m_refund_id);
    if (res.return_code === 3) return { state: 'PENDING', providerRef: body.m_refund_id };
    return {
      state: 'FAILED',
      providerRef: body.m_refund_id,
      error: `${res.return_code} ${res.return_message ?? ''}`,
    };
  }

  /** /refund only confirms that ZaloPay received the request; /query_refund has the final result. */
  private async refundOutcome(providerRef: string): Promise<RefundResult> {
    try {
      const state = await this.queryRefund(providerRef);
      return {
        state,
        providerRef,
        ...(state === 'FAILED' ? { error: 'ZaloPay reports the refund as failed' } : {}),
      };
    } catch (err) {
      return { state: 'PENDING', providerRef, error: String(err) };
    }
  }

  async queryRefund(providerRef: string): Promise<RefundResult['state']> {
    const body = { app_id: Number(this.appId), m_refund_id: providerRef, timestamp: Date.now() };
    const mac = hmac(this.key1, `${body.app_id}|${body.m_refund_id}|${body.timestamp}`);
    const res = await this.post<{ return_code: number; return_message?: string }>('/query_refund', {
      ...body,
      mac,
    });
    if (res.return_code === 1) return 'SUCCEEDED';
    if (res.return_code === 3) return 'PENDING';
    if (res.return_code === 2) return 'FAILED';
    // Any other code is an error of the lookup itself, not of the refund: never resend on it.
    throw new Error(`ZaloPay query_refund error ${res.return_code}: ${res.return_message ?? ''}`);
  }

  private query(reference: string) {
    const body = { app_id: Number(this.appId), app_trans_id: reference };
    const mac = hmac(this.key1, `${body.app_id}|${body.app_trans_id}|${this.key1}`);
    return this.post<{
      return_code: number;
      return_message?: string;
      sub_return_code?: number;
      is_processing?: boolean;
      amount?: number;
      zp_trans_id?: number;
    }>('/query', { ...body, mac });
  }

  private async post<T>(path: string, body: Record<string, unknown>): Promise<T> {
    const form = new URLSearchParams(
      Object.entries(body).map(([k, v]) => [k, String(v)] as [string, string]),
    );
    const res = await fetch(`${this.endpoint}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`ZaloPay ${path} HTTP ${res.status}`);
    const json = (await res.json()) as T;
    this.logger.debug(`ZaloPay ${path}: ${JSON.stringify(json)}`);
    return json;
  }
}

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
