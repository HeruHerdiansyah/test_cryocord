export enum LeadStage {
  NEW = 'NEW',
  CONTACTED = 'CONTACTED',
  QUALIFIED = 'QUALIFIED',
  NEGOTIATION = 'NEGOTIATION',
  CONTRACT_CREATED = 'CONTRACT_CREATED',
  SIGNED = 'SIGNED',
  INVOICED = 'INVOICED',
  PAID = 'PAID',
}

export const LEAD_STAGE_ORDER: LeadStage[] = [
  LeadStage.NEW,
  LeadStage.CONTACTED,
  LeadStage.QUALIFIED,
  LeadStage.NEGOTIATION,
  LeadStage.CONTRACT_CREATED,
  LeadStage.SIGNED,
  LeadStage.INVOICED,
  LeadStage.PAID,
];

export function isValidTransition(
  current: LeadStage,
  next: LeadStage,
): boolean {
  const currentIdx = LEAD_STAGE_ORDER.indexOf(current);
  const nextIdx = LEAD_STAGE_ORDER.indexOf(next);
  if (currentIdx === -1 || nextIdx === -1) return false;
  return nextIdx === currentIdx + 1;
}
