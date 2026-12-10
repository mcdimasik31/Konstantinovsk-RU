export function photoIndex(keys:string[],index:number){return keys.length?Math.min(keys.length-1,Math.max(0,Number.isFinite(index)?Math.floor(index):0)):0;}
export function nearbyPhotos(keys:string[],index:number){const i=photoIndex(keys,index);return keys.slice(Math.max(0,i-1),i+2);}
export function photoStillSelected(keys:string[],key:string){return !!key&&keys.includes(key);}
