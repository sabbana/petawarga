/**
 * Machine-readable map renderer colors sourced from docs/design/design-tokens.json.
 * Use these constants in MapLibre expressions instead of ad-hoc hex literals.
 */
export const MAP_STATUS_COLORS = {
  known: '#22815C',
  partial: '#B88726',
  unknown: '#72847C',
  candidate: '#9BA49D',
  ownHomeOverlay: '#3976CA',
  selected: '#176448',
  selectedStroke: '#143126',
  halo: '#FFFFFF',
} as const;
