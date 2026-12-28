/** A delayed response must not clear a newer login. Only the exact session
 * that made the protected request may be cleared after its own 401. */
export function shouldClearSessionOnUnauthorized(input:{status:number;path:string;requestToken:string|null;currentToken:string|null;aborted?:boolean}){
 return input.status===401&&!input.aborted&&!!input.requestToken&&input.currentToken===input.requestToken&&
  (input.path==="auth/me"||!input.path.startsWith("auth/"));
}
