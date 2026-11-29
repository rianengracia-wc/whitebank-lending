import { Module, type OnModuleInit } from '@nestjs/common';
import { DocumentStoredHooks, DocumentsModule } from '../documents';
import { HistoryModule } from '../history';
import { SimulatorsModule } from '../simulators';
import { IncomeVerificationService } from './income-verification.service';

/** S5b: the OCR handler attaches to the S5a document-stored hook; it adds no route. */
@Module({
  imports: [DocumentsModule, HistoryModule, SimulatorsModule],
  providers: [IncomeVerificationService],
  exports: [IncomeVerificationService],
})
export class IncomeVerificationModule implements OnModuleInit {
  constructor(
    private readonly hooks: DocumentStoredHooks,
    private readonly service: IncomeVerificationService,
  ) {}

  onModuleInit(): void {
    this.hooks.register((event) => this.service.handle(event));
  }
}
