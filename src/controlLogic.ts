export function scheduledDate(value:string):string|null{
 const m=value.trim().match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/);if(!m)return null;
 const [,y,mo,d,h,min]=m,raw=y+'-'+mo+'-'+d+'T'+h+':'+min+':00Z',utc=new Date(raw);
 if(!Number.isFinite(utc.getTime())||utc.toISOString().slice(0,16)!==raw.slice(0,16))return null;
 return new Date(utc.getTime()-10800000).toISOString();
}
export const validLimit=(s:string,min:number,max:number)=>/^\d{1,2}$/.test(s)&&Number(s)>=min&&Number(s)<=max;
export const exportSections=['posts','messages','city','comments','community_posts'] as const;
