import { describe, expect, it } from 'vitest';
import { csvCell, toCsv } from '@/lib/csv';

describe('csvCell', () => {
  it('quotes every field and doubles embedded quotes', () => {
    expect(csvCell('a')).toBe('"a"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('one, two\nthree')).toBe('"one, two\nthree"');
  });

  it.each(['=1+1', '+1', '-1', '@SUM(A1)', '=HYPERLINK("http://evil","x")', '\t=1', '\r=1'])(
    'neutralises a spreadsheet formula: %j',
    (value) => {
      expect(csvCell(value).startsWith('"\'')).toBe(true);
    },
  );

  it('leaves ordinary text and a formula character in the middle alone', () => {
    expect(csvCell('a=b')).toBe('"a=b"');
    expect(csvCell('asha@example.in')).toBe('"asha@example.in"');
  });

  it('writes nothing for null and undefined', () => {
    expect(csvCell(null)).toBe('""');
    expect(csvCell(undefined)).toBe('""');
  });
});

describe('toCsv', () => {
  it('writes a header and CRLF-terminated rows', () => {
    expect(toCsv(['email', 'n'], [['a@b.in', 1], ['=x', 2]])).toBe(
      '"email","n"\r\n"a@b.in","1"\r\n"\'=x","2"\r\n',
    );
  });
});
