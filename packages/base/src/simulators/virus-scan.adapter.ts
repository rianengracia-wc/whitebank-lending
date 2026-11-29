import { Inject, Injectable } from '@nestjs/common';
import type { VirusScanPort, VirusScanResult } from '@whitebank/contracts';
import { SimulatorSwitches } from './switches';

/**
 * The SIMULATED virus scan (S5a, ADR-002): a file containing the standard EICAR test string is infected, any other is
 * clean; the `virus_scan` switch makes it fail like the other adapters. Agent A implements it; wave 1 freezes the shape.
 */
@Injectable()
export class SimulatedVirusScan implements VirusScanPort {
  constructor(@Inject(SimulatorSwitches) private readonly switches: SimulatorSwitches) {}

  async scan(_content: Uint8Array): Promise<VirusScanResult> {
    void this.switches;
    throw new Error('S5a: not implemented yet');
  }
}
