import { Module } from '@nestjs/common';
import { BUREAU_PORT, CORE_PORT, DELINQUENCY_FEED_PORT, DISBURSEMENT_PORT, KYC_AML_PORT, OCR_PORT, VIRUS_SCAN_PORT } from '@whitebank/contracts';
import { SimulatedBureau, SimulatedCore, SimulatedDelinquencyFeed, SimulatedDisbursement, SimulatedKycAml } from './adapters';
import { SimulatorSwitches } from './switches';
import { SimulatedOcr } from './ocr.adapter';
import { SimulatedVirusScan } from './virus-scan.adapter';

/** Binds the five ports to their deterministic simulated adapters (ADR-002). Needs a DataSource in scope. */
@Module({
  providers: [
    SimulatorSwitches,
    { provide: BUREAU_PORT, useClass: SimulatedBureau },
    { provide: KYC_AML_PORT, useClass: SimulatedKycAml },
    { provide: CORE_PORT, useClass: SimulatedCore },
    { provide: DISBURSEMENT_PORT, useClass: SimulatedDisbursement },
    { provide: DELINQUENCY_FEED_PORT, useClass: SimulatedDelinquencyFeed },
    { provide: VIRUS_SCAN_PORT, useClass: SimulatedVirusScan },
    { provide: OCR_PORT, useClass: SimulatedOcr },
  ],
  exports: [SimulatorSwitches, BUREAU_PORT, KYC_AML_PORT, CORE_PORT, DISBURSEMENT_PORT, DELINQUENCY_FEED_PORT, VIRUS_SCAN_PORT, OCR_PORT],
})
export class SimulatorsModule {}
