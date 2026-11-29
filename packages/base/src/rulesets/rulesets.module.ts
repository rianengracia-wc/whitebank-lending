import { Module } from '@nestjs/common';
import { RuleSetsController } from './rulesets.controller';
import { RuleSetsService } from './rulesets.service';

@Module({ controllers: [RuleSetsController], providers: [RuleSetsService] })
export class RuleSetsModule {}
