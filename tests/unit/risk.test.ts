import { describe, expect, it } from 'vitest';
import { assess, hostFromInput, lookalikeOf, siteOf } from '../../lib/risk';

const saved = ['mybank.com', 'paypal.com', 'northshorecu.org'];

describe('siteOf and hostFromInput', () => {
  it('reduces a host to its site', () => {
    expect(siteOf('www.MyBank.com:8443')).toBe('mybank.com');
    expect(siteOf('login.secure.mybank.com')).toBe('mybank.com');
    expect(siteOf('192.168.1.10')).toBe('192.168.1.10');
  });
  it('accepts what people type and rejects what is not an address', () => {
    expect(hostFromInput('  MyBank.com ')).toBe('mybank.com');
    expect(hostFromInput('https://www.mybank.com/login?x=1')).toBe('mybank.com');
    expect(hostFromInput('my bank')).toBeNull();
    expect(hostFromInput('localhost')).toBeNull();
    expect(hostFromInput('')).toBeNull();
  });
});

describe('lookalikeOf', () => {
  it.each([
    ['mybamk.com', 'mybank.com'], // one letter changed
    ['rnybank.com', 'mybank.com'], // rn for m
    ['paypa1.com', 'paypal.com'], // 1 for l
    ['mybank-secure-login.com', 'mybank.com'], // name plus extra words
    ['mybank.com.account-check.net', 'mybank.com'], // real name used as a subdomain
    ['mybank.co', 'mybank.com'], // different ending
    ['northshorcu.org', 'northshorecu.org'], // long name, letter dropped
  ])('%s imitates %s', (host, target) => {
    expect(lookalikeOf(host, saved)).toBe(target);
  });
  it.each(['mybank.com', 'www.mybank.com', 'login.mybank.com', 'paypal.com', 'example.org', 'bankofthewest.com'])(
    '%s is not a lookalike',
    (host) => expect(lookalikeOf(host, saved)).toBeNull(),
  );
  it('ignores saved names too short to compare safely', () => {
    expect(lookalikeOf('abd.com', ['abc.com'])).toBeNull();
  });
});

describe('assess', () => {
  it('never pauses a page without a password field', () => {
    expect(assess('https://mybamk.com/', false, saved).risky).toBe(false);
    expect(assess('http://account-verify-now.test/', false, saved).risky).toBe(false);
  });
  it('does not pause the saved site itself', () => {
    expect(assess('https://www.mybank.com/login', true, saved)).toEqual({ risky: false, reasons: [] });
  });
  it('explains a lookalike in plain words that name both addresses', () => {
    const result = assess('https://mybank-secure-login.com/login', true, saved);
    expect(result.risky).toBe(true);
    expect(result.reasons.map((r) => r.code)).toEqual(['lookalike']);
    expect(result.reasons[0]?.text).toContain('mybank-secure-login.com');
    expect(result.reasons[0]?.text).toContain('mybank.com');
  });
  it('flags hosts on the known-dangerous list', () => {
    expect(assess('https://login.account-verify-now.test/x', true, []).reasons[0]?.code).toBe('known_dangerous');
  });
  it('flags numeric addresses and unprotected pages', () => {
    expect(assess('https://203.0.113.9/login', true, []).reasons[0]?.code).toBe('numeric_address');
    expect(assess('http://some-shop.example/login', true, []).reasons[0]?.code).toBe('not_encrypted');
    expect(assess('http://localhost:3000/login', true, []).risky).toBe(false);
  });
  it('ignores pages that are not web pages or not valid addresses', () => {
    expect(assess('chrome://settings', true, saved).risky).toBe(false);
    expect(assess('not a url', true, saved).risky).toBe(false);
  });
});
