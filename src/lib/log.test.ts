import { describe, expect, it } from 'vitest';
import { formatLogLine } from '@/lib/log';

const parse = (line: string) => JSON.parse(line) as Record<string, unknown>;

describe('formatLogLine', () => {
  it('writes one JSON object with level, event and time', () => {
    const line = formatLogLine('info', 'checkout.placed', { order: 'SVL-1', total: 4500 });
    expect(line).not.toContain('\n');
    const out = parse(line);
    expect(out).toMatchObject({ level: 'info', event: 'checkout.placed', order: 'SVL-1', total: 4500 });
    expect(typeof out.time).toBe('string');
  });

  it.each([
    'email',
    'customerEmail',
    'phone',
    'shipLine1',
    'postalCode',
    'password',
    'authToken',
    'razorpaySignature',
    'cookie',
    'shipName',
    'body',
  ])('redacts a field called %s whatever it holds', (key) => {
    const out = parse(formatLogLine('info', 'x', { [key]: 'some-value-123' }));
    expect(out[key]).toBe('[redacted]');
  });

  it('redacts email addresses inside free text and nested values', () => {
    const text = formatLogLine('error', 'x', {
      reason: 'could not deliver to asha.rao@gmail.com',
      nested: { note: 'write to buyer@example.co.in please' },
      list: ['ok', 'x@y.in'],
    });
    expect(text).not.toMatch(/@gmail|@example|x@y/);
    expect(text).toContain('could not deliver to [redacted]');
  });

  it('redacts secrets quoted inside an error message, its stack, and connection strings', () => {
    const error = new Error('connect failed password=hunter2 for postgresql://svl:s3cret@db.host/app token: abc123');
    const text = formatLogLine('error', 'x', { error, detail: 'api_key=zzz' });
    expect(text).not.toMatch(/hunter2|s3cret|abc123|zzz/);
  });

  it('keeps order numbers and internal ids', () => {
    const out = parse(
      formatLogLine('info', 'x', { order: 'SVL-482913', product: 'clx123', razorpayOrderId: 'order_Abc' }),
    );
    expect(out).toMatchObject({ order: 'SVL-482913', product: 'clx123', razorpayOrderId: 'order_Abc' });
  });

  it('serialises an Error with name, cleaned message, digest and a short stack', () => {
    const error = Object.assign(new Error('Unique constraint failed for buyer@example.in'), { digest: 'd123' });
    const out = parse(formatLogLine('error', 'x', { error })) as { error: Record<string, unknown> };
    expect(out.error.name).toBe('Error');
    expect(out.error.digest).toBe('d123');
    expect(String(out.error.message)).not.toContain('buyer@');
    expect(typeof out.error.stack).toBe('string');
    expect(String(out.error.stack).split('\n').length).toBeLessThanOrEqual(8);
  });

  it('survives circular references, bigint and very deep objects without throwing', () => {
    const a: Record<string, unknown> = { n: BigInt(1) };
    a.self = a;
    const deep = { l1: { l2: { l3: { l4: { l5: { l6: 'x' } } } } } };
    expect(() => formatLogLine('info', 'x', { a, deep })).not.toThrow();
    const out = parse(formatLogLine('info', 'x', { a, deep })) as { a: { n: string; self: unknown } };
    expect(out.a.n).toBe('1');
    expect(out.a.self).toBe('[circular]');
  });

  it('truncates very long strings', () => {
    const out = parse(formatLogLine('info', 'x', { note: 'a'.repeat(5000) })) as { note: string };
    expect(out.note.length).toBeLessThan(600);
  });

  it('does not let a field overwrite level, event or time', () => {
    const out = parse(formatLogLine('info', 'real.event', { level: 'debug', event: 'fake', time: 'never' }));
    expect(out.level).toBe('info');
    expect(out.event).toBe('real.event');
    expect(out.time).not.toBe('never');
  });
});
