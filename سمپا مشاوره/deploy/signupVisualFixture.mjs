// Synthetic, local-only UI fixture. No verification, registration or provider
// call is permitted; even the mocked start must use the exact sample contact.
export const samplePhone = "09120000000";
export const sampleEmail = "qa@example.invalid";
export function signupFixtureResponse(method,path,body) {
  if(method==="GET"&&path==="/api/auth/features")
    return {status:200,body:{phoneVerification:true,emailVerification:true}};
  if(method==="POST"&&path==="/api/auth/phone/start"&&body?.phone===samplePhone)
    return {status:200,body:{ok:true}};
  return {status:503,body:{error:"QA fixture: unavailable"}};
}
