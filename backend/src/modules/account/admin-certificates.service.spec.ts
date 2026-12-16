import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AssetsService } from '../assets/assets.service';
import { AdminCertificatesService } from './admin-certificates.service';

const admin = { id: 'mod-1', accountType: 'ADMIN' } as unknown as AuthenticatedUser;

function setup() {
  const certificate: Record<string, unknown> = {
    id: 'cert-1',
    shopId: 's1',
    title: 'Chứng nhận làng nghề truyền thống',
    verification: 'SELF_PROVIDED',
    verifiedBy: null,
    verifiedAt: null,
    version: 2,
  };
  const db = {
    certificate: {
      findUnique: jest.fn(() => Promise.resolve({ ...certificate })),
      updateMany: jest.fn(({ where, data }) => {
        if (
          where.version !== certificate.version ||
          where.verification !== certificate.verification
        )
          return Promise.resolve({ count: 0 });
        Object.assign(certificate, data);
        return Promise.resolve({ count: 1 });
      }),
    },
  };
  const service = new AdminCertificatesService(db as unknown as PrismaService, {} as AssetsService);
  return { service, certificate };
}

async function codeOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (err) {
    return (err as BusinessException).code;
  }
  return null;
}

describe('AdminCertificatesService (UC-02 Alt-06)', () => {
  it('AC-10: verifying the version on screen marks it "BQL đã xác minh" with who and when', async () => {
    const { service, certificate } = setup();
    await service.verify('cert-1', admin, 2);
    expect(certificate).toMatchObject({ verification: 'VERIFIED', verifiedBy: 'mod-1' });
    expect(certificate.verifiedAt).toBeInstanceOf(Date);
  });

  it('AC-12: the workshop changed it since the admin opened it, so ERR-UC02-02 and no label', async () => {
    const { service, certificate } = setup();
    expect(await codeOf(service.verify('cert-1', admin, 1))).toBe('ERR-UC02-02');
    expect(certificate.verification).toBe('SELF_PROVIDED');
  });

  it('BR-5: a certificate already verified by another admin gives ERR-UC02-02', async () => {
    const { service } = setup();
    await service.verify('cert-1', admin, 2);
    expect(await codeOf(service.verify('cert-1', admin, 2))).toBe('ERR-UC02-02');
  });
});
