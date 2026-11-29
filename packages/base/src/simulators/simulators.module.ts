import { Module } from '@nestjs/common';
import { BUREAU_PORT, CORE_PORT, DISBURSEMENT_PORT, KYC_AML_PORT, VIRUS_SCAN_PORT } from '@whitebank/contracts';
import { SimulatedBureau, SimulatedCore, SimulatedDisbursement, SimulatedKycAml } from './adapters';
import { SimulatorSwitches } from './switches';
import { SimulatedVirusScan } from './virus-scan.adapter';

/** Binds the four ports to their deterministic simulated adapters (ADR-002). Needs a DataSource in scope. */
@Module({
  providers: [
    SimulatorSwitches,
    { provide: BUREAU_PORT, useClass: SimulatedBureau },
    { provide: KYC_AML_PORT, useClass: SimulatedKycAml },
    { provide: CORE_PORT, useClass: SimulatedCore },
    { provide: DISBURSEMENT_PORT, useClass: SimulatedDisbursement },
    { provide: VIRUS_SCAN_PORT, useClass: SimulatedVirusScan },
  ],
  exports: [SimulatorSwitches, BUREAU_PORT, KYC_AML_PORT, CORE_PORT, DISBURSEMENT_PORT, VIRUS_SCAN_PORT],
})
export class SimulatorsModule {}
