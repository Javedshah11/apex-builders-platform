import { validateMappings, validateMappingHierarchy } from './visual.rules.js';
describe('explicit model mapping boundary', () => {
  const records = {
    building: new Set(['building-id']),
    floor: new Set(['floor-id']),
    unit: new Set(['unit-id']),
  };
  it('accepts unique named nodes with stable scoped IDs', () => {
    expect(() =>
      validateMappings(
        [{ kind: 'building', id: 'building-id', node: 'Tower' }],
        ['Tower'],
        records,
      ),
    ).not.toThrow();
  });
  it('rejects unknown, duplicated, hidden or cross-project records/nodes', () => {
    for (const mappings of [
      [{ kind: 'floor' as const, id: 'other-id', node: 'Floor' }],
      [{ kind: 'unit' as const, id: 'unit-id', node: 'Absent' }],
      [
        { kind: 'building' as const, id: 'building-id', node: 'Tower' },
        { kind: 'floor' as const, id: 'floor-id', node: 'Tower' },
      ],
    ])
      expect(() =>
        validateMappings(mappings, ['Tower', 'Floor'], records),
      ).toThrow();
  });
  it('requires mapped floors and units to descend from their inventory parent', () => {
    const mappings = [
      { kind: 'building' as const, id: 'b', node: 'Tower' },
      { kind: 'floor' as const, id: 'f', node: 'Floor' },
      { kind: 'unit' as const, id: 'u', node: 'Unit' },
    ];
    const floors = [{ id: 'f', building_id: 'b', level: 1 }],
      units = [{ id: 'u', building_id: 'b', floor: 1 }];
    expect(() =>
      validateMappingHierarchy(
        mappings,
        { Tower: null, Floor: 'Tower', Unit: 'Floor' },
        floors,
        units,
      ),
    ).not.toThrow();
    expect(() =>
      validateMappingHierarchy(
        mappings,
        { Tower: null, Floor: 'Tower', Unit: 'Tower' },
        floors,
        units,
      ),
    ).toThrow();
    expect(() =>
      validateMappingHierarchy(
        mappings,
        { Tower: null, Floor: null, Unit: 'Floor' },
        floors,
        units,
      ),
    ).toThrow();
  });
});
