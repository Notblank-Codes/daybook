import { describe, expect, it } from 'vitest';
import { friendlyAuthError } from './sync';

describe('auth messages', () => {
  it('turns server errors into plain words', () => {
    expect(friendlyAuthError(new Error('Invalid login credentials'))).toMatch(/don't match/);
    expect(friendlyAuthError(new Error('Email rate limit exceeded'))).toMatch(/Too many tries/);
    expect(friendlyAuthError(new Error('Signups not allowed for this instance'))).toMatch(/aren't open yet/);
    expect(friendlyAuthError(new Error('User already registered'))).toMatch(/already has an account/);
    expect(friendlyAuthError(new Error('Unable to validate email address: invalid format'))).toMatch(/looks wrong/);
    expect(friendlyAuthError(new Error('New password should be different from the old password.'))).toMatch(/different/);
    expect(friendlyAuthError(new TypeError('Failed to fetch'))).toMatch(/data is safe/);
    expect(friendlyAuthError(new Error('Something else'))).toBe('Something else');
  });
});
