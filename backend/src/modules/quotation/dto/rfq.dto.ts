import { Type } from 'class-transformer';
import {
  Allow,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type { DeclineReason, RfqSource } from '@prisma/client';

export class EligibleShopsDto {
  @IsOptional() @IsUUID() categoryId?: string;
  @IsOptional() @IsUUID() targetShopId?: string;
  @IsOptional() @IsUUID() sampleProductId?: string;
}

class PageDto {
  @IsOptional() @IsString() @MaxLength(20) q?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(214748364) page?: number;
}

export class BuyerRfqQuery extends PageDto {
  @IsOptional()
  @IsIn(['ALL', 'DRAFT', 'PROCESSING', 'ACCEPTED', 'EXPIRED', 'CANCELLED'])
  tab?: 'ALL' | 'DRAFT' | 'PROCESSING' | 'ACCEPTED' | 'EXPIRED' | 'CANCELLED';
}

export class InvitationQuery extends PageDto {
  @IsOptional()
  @IsIn(['ALL', 'PENDING', 'QUOTED', 'DECLINED', 'CLOSED'])
  tab?: 'ALL' | 'PENDING' | 'QUOTED' | 'DECLINED' | 'CLOSED';
}

// The global pipe rejects unknown fields. Domain validation is performed after
// merging the draft, under lock, so field errors use the appropriate UC code.
export class SaveRfqDto {
  @Allow() status?: 'DRAFT' | 'SENT';
  @Allow() source?: RfqSource;
  @Allow() targetShopId?: string | null;
  @Allow() sampleProductId?: string | null;
  @Allow() categoryId?: string | null;
  @Allow() specifications?: string;
  @Allow() quantity?: number;
  @Allow() unit?: string;
  @Allow() deliveryMethod?: 'PICKUP' | 'SHOP_DELIVERY';
  @Allow() recipientSnapshot?: unknown;
  @Allow() desiredDate?: string | null;
  @Allow() deadline?: string | null;
  @Allow() sampleAssetIds?: string[];
  @Allow() confirmBroadcast?: boolean;
}

export class ExtendRfqDto {
  @Allow() deadline!: string;
}

export class CancelRfqDto {
  @IsOptional() @IsString() @MaxLength(300) cancelReason?: string;
}

export class SubmitQuoteDto {
  @Allow() revision?: number;
  @Allow() unitPrice!: number;
  @Allow() shippingFee!: number;
  @Allow() leadTime!: number;
  @Allow() depositPercent!: number;
  @Allow() depositDeadlineDays?: number;
  @Allow() validUntil!: string;
  @Allow() terms?: string | null;
}

export class DeclineDto {
  @Allow() declineReason!: DeclineReason;
  @Allow() declineNote?: string | null;
}
