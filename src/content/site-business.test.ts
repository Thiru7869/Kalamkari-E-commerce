import { afterEach, describe, expect, it } from 'vitest';
import { businessDetails, grievanceDetails, site } from '@/content/site';

/**
 * The seller block is empty until the store supplies real values, and a field
 * that is not supplied renders nothing. Nothing here may ever be a placeholder.
 */

const business = site.business as {
  legalName: string;
  registeredAddress: string[];
  gstin: string;
  grievanceOfficer: string;
  grievanceContact: string;
  grievanceResponse: string;
};
const original = { ...business, registeredAddress: [...business.registeredAddress] };

afterEach(() => Object.assign(business, original));

describe('seller details', () => {
  it('ships empty: no invented registered name, address, GSTIN or officer', () => {
    expect(original).toEqual({
      legalName: '',
      registeredAddress: [],
      gstin: '',
      grievanceOfficer: '',
      grievanceContact: '',
      grievanceResponse: '',
    });
    expect(businessDetails()).toBeNull();
    expect(grievanceDetails()).toBeNull();
  });

  it('publishes only what was supplied, trimmed, with the GSTIN upper-cased', () => {
    business.gstin = ' 37abcde1234f1z5 ';
    business.registeredAddress = [' Line one ', '   ', 'Line two'];
    expect(businessDetails()).toEqual({ legalName: null, address: ['Line one', 'Line two'], gstin: '37ABCDE1234F1Z5' });
  });

  it('names a grievance officer only when there is both a person and a way to reach them', () => {
    business.grievanceOfficer = 'A. Person';
    expect(grievanceDetails()).toBeNull();
    business.grievanceContact = 'person@example.test';
    expect(grievanceDetails()).toEqual({ officer: 'A. Person', contact: 'person@example.test', response: null });
    business.grievanceResponse = 'within 48 hours';
    expect(grievanceDetails()?.response).toBe('within 48 hours');
    business.grievanceOfficer = '  ';
    expect(grievanceDetails()).toBeNull();
  });
});
