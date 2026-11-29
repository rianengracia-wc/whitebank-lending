import { PortMalformedError, parseKycAmlResult } from '@whitebank/contracts';

describe('related-party flag validation (S10a)', () => {
  const ok = { kyc: 'pass', sanctionsHit: false, fraud: 'low', simulated: true };
  it('AC-CMP-01 a malformed relatedParty is rejected, so the service treats KYC/AML as unavailable', () => {
    expect(() => parseKycAmlResult({ ...ok, relatedParty: 'yes' })).toThrow(PortMalformedError);
    expect(parseKycAmlResult({ ...ok, relatedParty: true })).toBeTruthy();
    expect(parseKycAmlResult(ok)).toBeTruthy();
  });
});
