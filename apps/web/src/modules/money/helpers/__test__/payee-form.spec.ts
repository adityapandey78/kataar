import { describe, expect, it } from 'vitest';
import {
  validateBank,
  EMPTY_PAYEE,
  toPayee,
  validatePayee,
} from '@/modules/money/helpers/payee-form';

const right = {
  businessType: 'llp',
  legalName: ' Indie Nights LLP ',
  pan: 'abcde 1234f',
  holderName: 'Indie Nights',
  accountNumber: '5010 0012 3456',
  accountAgain: '501000123456',
  ifsc: 'hdfc0001234',
};

describe('the payee form', () => {
  it('forgives spaces and small letters, and sends neither', () => {
    expect(validatePayee(right)).toEqual({});
    expect(toPayee(right)).toEqual({
      businessType: 'llp',
      legalName: 'Indie Nights LLP',
      pan: 'ABCDE1234F',
      holderName: 'Indie Nights',
      accountNumber: '501000123456',
      ifsc: 'HDFC0001234',
    });
  });

  it('names every field that is empty', () => {
    // An empty account number is the same twice
    expect(Object.keys(validatePayee(EMPTY_PAYEE)).toSorted()).toEqual([
      'accountNumber',
      'businessType',
      'holderName',
      'ifsc',
      'legalName',
      'pan',
    ]);
  });

  it.each([
    [{ accountAgain: '501000123457' }, 'accountAgain'],
    [{ ifsc: 'HDFC1001234' }, 'ifsc'],
    [{ accountNumber: '1234', accountAgain: '1234' }, 'accountNumber'],
  ])('finds what is wrong in %j', (mistake, field) => {
    expect(Object.keys(validateBank({ ...right, ...mistake }))).toEqual([field]);
  });
});
