import { Module } from '@nestjs/common';

/**
 * Owner: Lê Chi — docs/brd/05-village-map
 * UC-25..26: visiting hours, geocoding, map pins. Routes: /seller/shop/visiting|location|visiting-hours, /geocode, /map/pins/*.
 *
 * Registered in AppModule already: add controllers/providers here, never edit app.module.ts.
 */
@Module({
  controllers: [],
  providers: [],
})
export class VillageMapModule {}
