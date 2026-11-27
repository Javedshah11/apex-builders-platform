import { BadRequestException } from '@nestjs/common';
import type { VisualMappingDto } from './visual.dto.js';
export function validateMappings(
  mappings: VisualMappingDto[],
  nodes: string[],
  records: Record<string, Set<string>>,
) {
  const seenNodes = new Set<string>(),
    seenRecords = new Set<string>();
  for (const m of mappings) {
    if (
      !nodes.includes(m.node) ||
      !records[m.kind]?.has(m.id) ||
      seenNodes.has(m.node) ||
      seenRecords.has(m.kind + ':' + m.id)
    )
      throw new BadRequestException(
        'Each mapping needs a unique model node and a valid visible record from this project',
      );
    seenNodes.add(m.node);
    seenRecords.add(m.kind + ':' + m.id);
  }
}
export function validateMappingHierarchy(
  mappings: VisualMappingDto[],
  parents: Record<string, string | null>,
  floors: { id: string; building_id: string; level: number }[],
  units: { id: string; building_id: string | null; floor: number | null }[],
) {
  const below = (node: string, ancestor: string | undefined) => {
    const seen = new Set<string>();
    let at: string | null = node;
    while (at && !seen.has(at)) {
      if (at === ancestor) return true;
      seen.add(at);
      at = parents[at] ?? null;
    }
    return false;
  };
  for (const m of mappings) {
    if (m.kind === 'building') continue;
    const record =
      m.kind === 'floor'
        ? floors.find((r) => r.id === m.id)
        : units.find((r) => r.id === m.id);
    const building = mappings.find(
      (r) => r.kind === 'building' && r.id === record?.building_id,
    );
    if (!building || !below(m.node, building.node))
      throw new BadRequestException(
        'Floor/unit nodes must descend from their mapped inventory building',
      );
    if (m.kind === 'unit') {
      const u = units.find((r) => r.id === m.id),
        floor = floors.find(
          (f) => f.building_id === u?.building_id && f.level === u?.floor,
        ),
        floorMapping = mappings.find(
          (r) => r.kind === 'floor' && r.id === floor?.id,
        );
      if (floorMapping && !below(m.node, floorMapping.node))
        throw new BadRequestException(
          'Unit node must descend from its mapped inventory floor',
        );
    }
  }
}
