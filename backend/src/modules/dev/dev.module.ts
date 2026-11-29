import { Module } from '@nestjs/common';
import { DevController } from './dev.controller';

/** Imported by AppModule through ConditionalModule: absent from the app unless explicitly enabled. */
@Module({
  controllers: [DevController],
})
export class DevModule {}

export const isDevModuleEnabled = (env: NodeJS.ProcessEnv): boolean =>
  env.NODE_ENV === 'development' && env.DEV_LOGIN_ENABLED === 'true';
