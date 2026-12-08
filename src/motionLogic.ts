export const motion={fast:140,normal:220,sheet:260,press:.96,spring:{damping:22,stiffness:260,mass:.8,overshootClamping:true}} as const;
export function audioLevel(db:number|undefined){return typeof db==='number'&&Number.isFinite(db)?Math.max(0,Math.min(1,(db+60)/60)):0;}
export function shiftWave(previous:number[],db:number|undefined){return [...previous.slice(1),audioLevel(db)];}
