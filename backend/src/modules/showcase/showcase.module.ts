import { Module } from '@nestjs/common';
import { AssetsModule } from '../assets/assets.module';
import { SellerShopController } from './seller-shop.controller';
import { SellerShopService } from './seller-shop.service';

/**
 * Owner: Lê Chi (UC-06..11, 13) · Hưng Phan (UC-12 categories) — docs/brd/02-showcase
 * Home blocks, shops, products, search, seller shop/products, categories. Routes: /home/*, /shops/*, /products/*, /seller/shop*, /seller/products/*, /categories, /admin/categories/*.
 *
 * Registered in AppModule already: add controllers/providers here, never edit app.module.ts.
 */
@Module({
  imports: [AssetsModule],
  controllers: [SellerShopController],
  providers: [SellerShopService],
})
export class ShowcaseModule {}
