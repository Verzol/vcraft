import { HttpStatus, Injectable } from '@nestjs/common';
import { CertificateVerification } from '@prisma/client';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { SysError } from '../../common/exceptions/error-codes';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AssetsService } from '../assets/assets.service';
import { moderationError, ModerationError } from './admin-applications.service';

/**
 * UC-02 Alt-06: admins check the certificates workshops post on their shop (UC-07) and mark them
 * "BQL đã xác minh". No notification either way (BR-9).
 */
@Injectable()
export class AdminCertificatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly assets: AssetsService,
  ) {}

  /** Waiting ones (self-provided) oldest change first; verified ones newest first. */
  async list(verification: CertificateVerification = CertificateVerification.SELF_PROVIDED) {
    const [rows, counts] = await Promise.all([
      this.prisma.certificate.findMany({
        where: { verification },
        orderBy: {
          updatedAt: verification === CertificateVerification.SELF_PROVIDED ? 'asc' : 'desc',
        },
        take: 100,
        include: {
          shop: { select: { id: true, name: true, slug: true } },
          verifier: { select: { fullName: true } },
        },
      }),
      this.prisma.certificate.groupBy({ by: ['verification'], _count: { _all: true } }),
    ]);
    const images = await this.prisma.asset.findMany({
      where: { ownerKind: 'CERTIFICATE', ownerId: { in: rows.map((c) => c.id) } },
      orderBy: { position: 'asc' },
    });
    return {
      items: rows.map((c) => ({
        id: c.id,
        title: c.title,
        verification: c.verification,
        version: c.version,
        shop: c.shop,
        verifier: c.verifier,
        verifiedAt: c.verifiedAt,
        updatedAt: c.updatedAt,
        images: images.filter((a) => a.ownerId === c.id).map((a) => this.assets.toView(a)),
      })),
      counts: Object.fromEntries(counts.map((c) => [c.verification, c._count._all])),
    };
  }

  /**
   * Alt-06 step 2-3. Only the version the admin looked at is verified: if the workshop edited the
   * title or images since (which bumps `version` and resets the label), ERR-UC02-02 (AC-12).
   */
  async verify(id: string, actor: AuthenticatedUser, version: number) {
    const certificate = await this.prisma.certificate.findUnique({ where: { id } });
    if (!certificate) {
      throw new BusinessException(
        SysError.NOT_FOUND,
        'Không tìm thấy chứng nhận.',
        HttpStatus.NOT_FOUND,
      );
    }
    const { count } = await this.prisma.certificate.updateMany({
      where: { id, version, verification: CertificateVerification.SELF_PROVIDED },
      data: {
        verification: CertificateVerification.VERIFIED,
        verifiedBy: actor.id,
        verifiedAt: new Date(),
      },
    });
    if (count === 0) {
      throw moderationError(ModerationError.ALREADY_HANDLED, {
        verification: certificate.verification,
        version: certificate.version,
      });
    }
    return { id, verification: CertificateVerification.VERIFIED };
  }
}
