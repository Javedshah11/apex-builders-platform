import {
  appointmentTransitions,
  instant,
  leadTransitions,
  validTimeZone,
} from './crm.rules.js';
describe('CRM state and time boundaries', () => {
  it('requires qualification before a won outcome', () => {
    expect(leadTransitions.NEW).not.toContain('WON');
    expect(leadTransitions.NEGOTIATION).toContain('WON');
    expect(leadTransitions.WON).toEqual([]);
    expect(leadTransitions.LOST).toContain('CONTACTED');
  });
  it('does not confirm a requested visit or reopen closed appointments', () => {
    expect(appointmentTransitions.REQUESTED).not.toContain('CONFIRMED');
    expect(appointmentTransitions.SCHEDULED).toContain('CONFIRMED');
    for (const state of ['COMPLETED', 'CANCELLED', 'NO_SHOW'])
      expect(appointmentTransitions[state]).toEqual([]);
  });
  it('validates timezone identifiers without changing stored instants', () => {
    expect(validTimeZone('Asia/Karachi')).toBe(true);
    expect(validTimeZone('America/New_York')).toBe(true);
    expect(validTimeZone('Not/A_Timezone')).toBe(false);
  });
  it('requires an explicit UTC offset and normalizes instants', () => {
    expect(instant('2030-01-01T10:00+05:00').toISOString()).toBe(
      '2030-01-01T05:00:00.000Z',
    );
    expect(() => instant('2030-01-01T10:00')).toThrow();
    expect(() => instant('not a date')).toThrow();
  });
});
