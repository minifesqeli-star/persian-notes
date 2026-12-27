import type {PlanKey} from "./planIdentity";

export const planRanks:Record<PlanKey,number>={base:1,smart:2,all:3};
export const isPlanKey=(tier:unknown):tier is PlanKey=>tier==="base"||tier==="smart"||tier==="all";
export type PlanChangeOption={tier:PlanKey;amountToman:number;periodDays:number};
export type PlanChangeProjection={
  cycleId:string;
  currentTier:PlanKey;
  endsAt:number;
  state:"active"|"expired";
  options:PlanChangeOption[];
  selectedTier:PlanKey|null;
};
export function selectedPlanChange(plan:PlanChangeProjection|null|undefined) {
  return plan?.options.find(o=>o.tier===plan.selectedTier);
}
