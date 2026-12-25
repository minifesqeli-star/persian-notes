import type {Plan} from "./plan";
/** Ephemeral local binding for a reviewable suggestion. Not an identifier,
 * permission or persisted record. Conservative invalidation on any change
 * to the underlying planning data, student or known capacity. */
export function planDraftContext(student:string,plan:Plan,capacity:number){
 return JSON.stringify([student,capacity,plan]);
}
export function draftContextMatches(draft:string|undefined,current:string){
 return typeof draft==="string"&&draft===current;
}
