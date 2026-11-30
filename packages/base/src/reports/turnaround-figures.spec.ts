import { turnaroundFigures } from './reports.service';

describe('turnaroundFigures (S9c)', () => {
  it('gives zeros for no pairs', () => expect(turnaroundFigures([])).toEqual({ count: 0, medianSeconds: 0, maxSeconds: 0 }));
  it('takes the middle value for an odd count', () => expect(turnaroundFigures([9 * 3600, 3600, 7200])).toEqual({ count: 3, medianSeconds: 7200, maxSeconds: 9 * 3600 }));
  it('takes the mean of the two middle values, rounded, for an even count', () => expect(turnaroundFigures([1, 2, 4, 10])).toEqual({ count: 4, medianSeconds: 3, maxSeconds: 10 }));
  it('rounds a half up like percentile_cont then round', () => expect(turnaroundFigures([1, 2]).medianSeconds).toBe(2));
});
