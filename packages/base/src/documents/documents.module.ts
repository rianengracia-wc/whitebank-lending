import { Module } from '@nestjs/common';
import { DOCUMENT_STORAGE_PORT } from '@whitebank/contracts';
import { ApplicationsModule } from '../applications/applications.module';
import { HistoryModule } from '../history';
import { SimulatorsModule } from '../simulators';
import { DocumentsController } from './documents.controller';
import { DocumentStoredHooks } from './documents.hooks';
import { DocumentsService } from './documents.service';
import { DatabaseDocumentStorage } from './storage';

/** Case documents for staff (S5a). The document store sits behind a port; the virus scan comes from the simulators module. */
@Module({
  imports: [ApplicationsModule, HistoryModule, SimulatorsModule],
  controllers: [DocumentsController],
  providers: [DocumentsService, DocumentStoredHooks, { provide: DOCUMENT_STORAGE_PORT, useClass: DatabaseDocumentStorage }],
  exports: [DocumentsService, DocumentStoredHooks, DOCUMENT_STORAGE_PORT],
})
export class DocumentsModule {}
