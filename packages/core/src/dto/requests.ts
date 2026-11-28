import { IsArray, IsIn, IsInt, IsNotEmpty, IsString, IsUUID, MaxLength, Min, registerDecorator, ValidationOptions } from 'class-validator';
import { isMoneyString } from '../shared/money';
import { CONSENT_TYPES, type ConsentType } from '../shared/status';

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
