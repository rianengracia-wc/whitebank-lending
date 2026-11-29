import { Inject, Injectable } from '@nestjs/common';
import type { VirusScanPort, VirusScanResult } from '@whitebank/contracts';
import { misbehave } from './adapters';
import { SimulatorSwitches } from './switches';

/** The standard, harmless EICAR antivirus test string. */
const EICAR = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

/**
 * The SIMULATED virus scan (S5a, ADR-002): a file containing the standard EICAR test string is infected, any other is
 * clean; the `virus_scan` switch makes it fail like the other adapters.
 */
@Injectable()
export class SimulatedVirusScan implements VirusScanPort {
  constructor(@Inject(SimulatorSwitches) private readonly switches: SimulatorSwitches) {}

  async scan(content: Uint8Array): Promise<VirusScanResult> {
    if ((await misbehave(this.switches, 'virus_scan')) === 'malformed') return 'not a scan result' as unknown as VirusScanResult;
    return Buffer.from(content).includes(EICAR)
      ? { verdict: 'infected', signature: 'EICAR-Test-File', simulated: true }
      : { verdict: 'clean', simulated: true };
  }
}
