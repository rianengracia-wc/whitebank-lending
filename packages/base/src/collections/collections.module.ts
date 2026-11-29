import { Module } from '@nestjs/common';
import { SimulatorsModule } from '../simulators';
import { CollectionsController } from './collections.controller';
import { CollectionsClock, CollectionsService } from './collections.service';

@Module({
  imports: [SimulatorsModule],
  controllers: [CollectionsController],
  providers: [CollectionsService, CollectionsClock],
  exports: [CollectionsService, CollectionsClock],
})
export class CollectionsModule {}
