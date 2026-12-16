import { Module } from '@nestjs/common';
import { AdminCategoriesController, CategoriesController } from './categories.controller';
import { CategoriesService } from './categories.service';

/**
 * Owner: Lê Chi (UC-06..11, 13) · Hưng Phan (UC-12 categories) — docs/brd/02-showcase
 * Home blocks, shops, products, search, seller shop/products, categories. Routes: /home/*, /shops/*, /products/*, /seller/shop*, /seller/products/*, /categories, /admin/categories/*.
 *
 * Registered in AppModule already: add controllers/providers here, never edit app.module.ts.
 */
@Module({
  controllers: [CategoriesController, AdminCategoriesController],
  providers: [CategoriesService],
})
export class ShowcaseModule {}
