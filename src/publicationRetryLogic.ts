export type PublicationRequest={signature:string;id:string};
export function requestFor(previous:PublicationRequest|null,signature:string,makeId:()=>string):PublicationRequest{return previous?.signature===signature?previous:{signature,id:makeId()};}
export function missingIndices(keys:string[],missing:string[]){const set=new Set(missing);return keys.map((key,index)=>({key,index})).filter(x=>set.has(x.key));}
