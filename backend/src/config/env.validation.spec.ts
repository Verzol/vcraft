import { validateEnv } from './env.validation';

const problems = (env: Record<string, unknown>) => {
  try {
    validateEnv(env);
    return '';
  } catch (err) {
    return (err as Error).message;
  }
};

describe('validateEnv: simulated ZaloPay refunds', () => {
  const zalopay = { NODE_ENV: 'production', PAYMENT_DRIVER: 'zalopay' };
  const refused = 'ZALOPAY_REFUND_MODE: mock is not allowed in production';

  it('are refused in production unless ALLOW_MOCK_PAYMENTS=true', () => {
    expect(problems({ ...zalopay, ZALOPAY_REFUND_MODE: 'mock' })).toContain(refused);
    expect(
      problems({ ...zalopay, ZALOPAY_REFUND_MODE: 'mock', ALLOW_MOCK_PAYMENTS: 'true' }),
    ).not.toContain(refused);
    expect(problems(zalopay)).not.toContain('ZALOPAY_REFUND_MODE');
  });

  it('rejects an unknown mode', () => {
    expect(problems({ ZALOPAY_REFUND_MODE: 'fake' })).toContain('ZALOPAY_REFUND_MODE');
  });
});
