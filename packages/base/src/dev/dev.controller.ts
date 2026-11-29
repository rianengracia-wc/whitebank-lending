import { Body, Controller, ForbiddenException, Get, Inject, Logger, Param, Put } from '@nestjs/common';
import { Roles, SetSimulatorRequest } from '@whitebank/core';
import type { SimulatorState, SimulatorStateDto } from '@whitebank/core';
import { SimulatorSwitches } from '../simulators/switches';

export const DEMO_MODE = Symbol('DEMO_MODE');

/** The simulator switches (design D4). Demo operator only, and only in demo mode. */
@Controller('dev/simulators')
export class DevController {
  private readonly logger = new Logger(DevController.name);

  constructor(
    private readonly switches: SimulatorSwitches,
    @Inject(DEMO_MODE) private readonly demoMode: boolean,
  ) {}

  @Roles('demo_operator')
  @Get()
  state(): SimulatorStateDto {
    this.requireDemoMode();
    return this.switches.snapshot();
  }

  @Roles('demo_operator')
  @Put(':name')
  set(@Param('name') name: string, @Body() body: SetSimulatorRequest): SimulatorState {
    this.requireDemoMode();
    const next = this.switches.set(name, body.mode, body.times);
    this.logger.log(`Simulator switch changed: ${name} -> ${next.mode}`);
    return next;
  }

  private requireDemoMode(): void {
    if (!this.demoMode) throw new ForbiddenException('Demo mode is off: the simulator switches cannot be changed.');
  }
}
