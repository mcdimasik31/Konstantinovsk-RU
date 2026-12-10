// Keep the password recovery intent when MFA temporarily unmounts the account screen.
let pending:string|null=null;
export const beginRecovery=(email:string)=>{pending=email.trim().toLowerCase();};
export const clearRecovery=()=>{pending=null;};
export const recoveryPending=(email?:string|null)=>!!pending&&pending===email?.trim().toLowerCase();
export const recoveryInProgress=()=>pending!==null;
