import {z} from "zod";
import {intakeGrades,intakeLevels,intakeGoals,intakeChallenges,intakeExams,intakeCallTimes,intakeError,intakeProjection,normalizeIntakeExams,validIntakeExams,type StudentIntake} from "../studentIntake";
import type {StudyField} from "../orderServiceV2";
export const intakeGradeSchema=z.enum(intakeGrades);
const minute=z.number().int().min(0).max(1440).nullable();
const time=z.string().max(5);
// Existing mobile clients post a scalar; all validated output is canonical.
export const intakeExamSchema=z.union([
 z.enum(intakeExams),z.literal(""),
 z.array(z.enum(intakeExams)).max(intakeExams.length).refine(validIntakeExams),
]).transform(normalizeIntakeExams);
export const intakeDraftSchema=z.object({
 firstName:z.string().max(50),lastName:z.string().max(50),goal:z.enum(intakeGoals).or(z.literal("")),
 levels:z.record(z.string().max(80),z.enum(intakeLevels)).refine(v=>Object.keys(v).length<=12),
 actualMinutes:minute,actualTests:z.number().int().min(0).max(500).nullable(),
 challenges:z.array(z.enum(intakeChallenges)).max(intakeChallenges.length).refine(v=>new Set(v).size===v.length),
 capacity:z.array(minute).length(7),
 fixed:z.enum(["yes","no",""]),blocks:z.array(z.object({title:z.string().max(80),days:z.array(z.number().int().min(0).max(6)).max(7).refine(v=>new Set(v).size===v.length),start:time,end:time}).strict()).max(12),
 exam:intakeExamSchema,callTime:z.enum(intakeCallTimes).or(z.literal("")),notes:z.string().max(1000)
}).strict();
export function confirmedIntake(raw:unknown,field:StudyField,grade:unknown){
 const intake=intakeDraftSchema.parse(raw) as StudentIntake,g=intakeGradeSchema.parse(grade);
 for(let i=0;i<6;i++)if(intakeError(intake,field,i))throw Error("PROFILE_EVIDENCE_REQUIRED");
 return intakeProjection(intake,field,g);
}
