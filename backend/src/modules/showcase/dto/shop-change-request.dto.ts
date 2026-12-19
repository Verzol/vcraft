import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsString } from 'class-validator';

/**
 * `POST /seller/shop/change-requests` (UC-07 Alt-03, UC-25 Alt-11). Send the name, the address or
 * both; an address change must carry the proposed pin (data dictionary `shop_changes`).
 * Rules are checked in SellerShopService so errors come back as ERR-UC07-01.
 */
export class ShopChangeRequestDto {
  @ApiPropertyOptional({ example: 'Xưởng mây tre Bình An', maxLength: 150 })
  @IsOptional()
  @IsString()
  proposedName?: string;

  @ApiPropertyOptional({ example: 'Thôn Phú Vinh, Chương Mỹ, Hà Nội', maxLength: 200 })
  @IsOptional()
  @IsString()
  proposedAddress?: string;

  @ApiPropertyOptional({ example: 20.9015, description: 'Bắt buộc khi đổi địa chỉ, [-90, 90]' })
  @IsOptional()
  @IsNumber()
  proposedLatitude?: number;

  @ApiPropertyOptional({ example: 105.7012, description: 'Bắt buộc khi đổi địa chỉ, [-180, 180]' })
  @IsOptional()
  @IsNumber()
  proposedLongitude?: number;
}
