export type LockDelay=0|30|60|300;
export function lockDelay(raw:unknown):LockDelay{const n=typeof raw==='string'?Number(raw):raw;return n===30||n===60||n===300?n:0;}
export function shouldRelock(delay:LockDelay,leftAt:number|null,now:number){return leftAt!==null&&(delay===0||now<leftAt||now-leftAt>=delay*1000);}
