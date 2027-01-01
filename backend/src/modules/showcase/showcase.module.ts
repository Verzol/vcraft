import { Module } from '@nestjs/common';
import { AssetsModule } from '../assets/assets.module';
import { AdminCategoriesController, CategoriesController } from './categories.controller';
import { CategoriesService } from './categories.service';
import { SellerProductsController } from './seller-products.controller';
import { SellerProductsService } from './seller-products.service';
import { SellerShopController } from './seller-shop.controller';
import { SellerShopService } from './seller-shop.service';
import { ShopsController } from './shops.controller';
import { ShopsService } from './shops.service';

/**
 * Owner: Lê Chi (UC-06..11, 13) · Hưng Phan (UC-12 categories) — docs/brd/02-showcase
 * Home blocks, shops, products, search, seller shop/products, categories. Routes: /home/*, /shops/*, /products/*, /seller/shop*, /seller/products/*, /categories, /admin/categories/*.
 *
 * Registered in AppModule already: add controllers/providers here, never edit app.module.ts.
 */
@Module({
  imports: [AssetsModule],
  controllers: [
    CategoriesController,
    AdminCategoriesController,
    SellerShopController,
    SellerProductsController,
    ShopsController,
  ],
  providers: [CategoriesService, SellerShopService, SellerProductsService, ShopsService],
})
export class ShowcaseModule {}
