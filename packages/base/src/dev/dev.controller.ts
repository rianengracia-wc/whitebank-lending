import { Body, Controller, Get, Inject, NotImplementedException, Param, Put } from '@nestjs/common';
import { Roles, SetSimulatorRequest } from '@whitebank/core';
import type { SimulatorState, SimulatorStateDto } from '@whitebank/core';
import { SimulatorSwitches } from '../simulators/switches';

export const DEMO_MODE = Symbol('DEMO_MODE');

/** Frozen route shape (design D4); the behavior arrives in task 2.3. Demo operator only, and only in demo mode. */
@Controller('dev/simulators')
export class DevController {
  constructor(
    private readonly switches: SimulatorSwitches,
    @Inject(DEMO_MODE) private readonly demoMode: boolean,
  ) {}

  @Roles('demo_operator')
  @Get()
  state(): SimulatorStateDto {
    void this.switches;
    void this.demoMode;
    throw new NotImplementedException('Task 2.3');
  }

  @Roles('demo_operator')
  @Put(':name')
  set(@Param('name') _name: string, @Body() _body: SetSimulatorRequest): SimulatorState {
    throw new NotImplementedException('Task 2.3');
  }
}
