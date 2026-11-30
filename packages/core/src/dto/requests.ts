import { IsArray, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, Matches, Min, MinLength, ValidateIf, registerDecorator, ValidationOptions } from 'class-validator';
import { PageQuery } from './page-query';
import { isMoneyString } from '../shared/money';
import { RECOMMENDATION_DECISIONS, type RecommendationDecision } from '../shared/dto';
import { CONSENT_TYPES, type ConsentType } from '../shared/status';
import { ALL_CONSENT_TYPES, CONSENT_STATUSES, type AnyConsentType } from '../shared/consent';

/** The value must be a decimal string with at most two decimals; a JSON number is rejected (ADR-001 R1). */
export function IsMoneyString(options?: ValidationOptions) {
  return (object: object, propertyName: string): void =>
    registerDecorator({
      name: 'isMoneyString',
      target: object.constructor,
      propertyName,
      options,
      validator: {
        validate: (value: unknown) => isMoneyString(value),
        defaultMessage: () => 'must be a decimal string with at most two decimals, for example "150000.00"',
      },
    });
}

export class LoginRequest {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  username!: string;

  /** bcrypt only uses the first 72 bytes; capping stops unbounded hashing work per request. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(72)
  password!: string;
}

export class CreateApplicationRequest {
  @IsUUID()
  applicantId!: string;

  @IsUUID()
  productId!: string;

  @IsMoneyString()
  amount!: string;

  /** Only bounds garbage here; the product's own limits are checked against the product. */
  @IsInt()
  @Min(1)
  tenorMonths!: number;

  /** The consent types the applicant granted. The server stores the time, terms version and channel. */
  @IsArray()
  @IsIn(CONSENT_TYPES, { each: true })
  consents!: ConsentType[];
}

/** A loan officer's recommendation on a referred case. Every one departs from the automated outcome, so a reason and a rationale are required (A31). */
export class RecommendationRequest {
  @IsIn(RECOMMENDATION_DECISIONS)
  decision!: RecommendationDecision;

  /** A counter-offer carries its own terms; the product limits are checked against the product. */
  @ValidateIf((o: RecommendationRequest) => o.decision === 'counter_offer')
  @IsMoneyString()
  amount?: string;

  @ValidateIf((o: RecommendationRequest) => o.decision === 'counter_offer')
  @IsInt()
  @Min(1)
  tenorMonths?: number;

  @IsString()
  @IsNotEmpty()
  reasonCode!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  rationale!: string;
}

/** An approver's decline needs a reason code and a rationale (AC-F2-17). */
export class DeclineRequest {
  @IsString()
  @IsNotEmpty()
  reasonCode!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  rationale!: string;
}


/** Sets one simulator switch. The mode is checked against the switch in the service (it differs per switch). */
export class SetSimulatorRequest {
  @IsString()
  @IsNotEmpty()
  mode!: string;

  /** Calls the mode applies to before it clears itself; omitted means until changed. */
  @IsOptional()
  @IsInt()
  @Min(1)
  times?: number;
}

/** Withdraw or cancel a case: the reason is stored with the history entry (LND-WF-012); whitespace alone does not count. */
export class CloseCaseRequest {
  @IsString()
  @Matches(/\S/, { message: 'reason must not be blank' })
  @MaxLength(500)
  reason!: string;
}
/** Why a consent is withdrawn (AC-S10B-12). The service trims it and refuses fewer than 3 characters. */
export class RevokeConsentRequest {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;
}

/** Filters of the Compliance consent records list (AC-S10B-26, 28). */
export class ConsentRecordsQuery extends PageQuery {
  @IsOptional()
  @IsIn(['active', 'revoked'])
  status?: Exclude<(typeof CONSENT_STATUSES)[number], 'not_given'>;

  @IsOptional()
  @IsIn(ALL_CONSENT_TYPES)
  type?: AnyConsentType;
}
