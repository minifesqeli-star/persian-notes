import { Plan } from "../plan";
import { planPdf } from "./planPdf";
export const dailyPdf = (p: Plan, mode: number) => planPdf(p, () => {}, mode);
