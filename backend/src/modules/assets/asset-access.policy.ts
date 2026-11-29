import { Injectable } from '@nestjs/common';
import { AccountType, Asset, PermissionGroup } from '@prisma/client';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { hasAdminPermission, isActiveAdmin } from '../../common/auth/permissions';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { PRIVATE_OWNER_KINDS } from './asset.constants';

/**
 * Decides who may read a file through GET /assets/:id/content.
 * Deny by default: a private file is readable only when a rule below grants it.
 * Feature owners refine their rule here when their module lands (UC-01/02, UC-18/19, UC-27/28).
 */
@Injectable()
export class AssetAccessPolicy {
  constructor(private readonly prisma: PrismaService) {}

  async canRead(asset: Asset, user: AuthenticatedUser | null): Promise<boolean> {
    if (!PRIVATE_OWNER_KINDS.has(asset.ownerKind)) return true;
    if (user && asset.uploadedById === user.id) return true;
    if (!asset.ownerId) return false; // not attached yet: uploader only

    switch (asset.ownerKind) {
      case 'APPLICATION':
        return this.canReadApplication(asset.ownerId, user);
      case 'ARTICLE':
        return this.canReadArticle(asset.ownerId, user);
      case 'RFQ':
        return this.canReadRfq(asset.ownerId, user);
      default:
        return false;
    }
  }

  /** Applicant themself, or a moderator (UC-01/02). */
  private async canReadApplication(applicationId: string, user: AuthenticatedUser | null) {
    if (!user) return false;
    if (hasAdminPermission(user, PermissionGroup.MODERATION_CATALOG)) return true;
    const application = await this.prisma.application.findUnique({
      where: { id: applicationId },
      select: { accountId: true },
    });
    return application?.accountId === user.id;
  }

  /** Public published news: everyone. Internal published: artisans and admins. Otherwise: NEWS admins (UC-27/28). */
  private async canReadArticle(articleId: string, user: AuthenticatedUser | null) {
    if (user && hasAdminPermission(user, PermissionGroup.NEWS)) return true;
    const article = await this.prisma.article.findUnique({
      where: { id: articleId },
      select: { state: true, audience: true },
    });
    if (!article || article.state !== 'PUBLISHED') return false;
    if (article.audience === 'PUBLIC') return true;
    return (
      !!user && ((user.accountType === AccountType.ARTISAN && !!user.shopId) || isActiveAdmin(user))
    );
  }

  /** The buyer, an invited shop, or a transaction monitor (UC-18/19, UC-35). */
  private async canReadRfq(rfqId: string, user: AuthenticatedUser | null) {
    if (!user) return false;
    if (hasAdminPermission(user, PermissionGroup.TRANSACTION_MONITORING)) return true;
    const rfq = await this.prisma.rfq.findUnique({
      where: { id: rfqId },
      select: { buyerId: true },
    });
    if (!rfq) return false;
    if (rfq.buyerId === user.id) return true;
    if (!user.shopId) return false;
    const invitation = await this.prisma.invitation.findUnique({
      where: { rfqId_shopId: { rfqId, shopId: user.shopId } },
      select: { id: true },
    });
    return invitation !== null;
  }
}
