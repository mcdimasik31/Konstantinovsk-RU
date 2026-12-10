export function storyProgress(elapsed:number,duration:number){return Number.isFinite(elapsed)&&Number.isFinite(duration)&&duration>0?Math.max(0,Math.min(1,elapsed/duration)):0;}
export function storyIsLive(expires:string,now:number){const end=Date.parse(expires);return Number.isFinite(end)&&end>now;}
export function storyGroups<T extends {author_id:string;community_id?:string|null;seen:boolean}>(rows:T[]):T[]{const groups=new Map<string,T>();for(const row of rows){const key=row.community_id?'c:'+row.community_id:'u:'+row.author_id;const old=groups.get(key);if(!old||old.seen&&!row.seen)groups.set(key,row);}return Array.from(groups.values());}
export function nextTrack(index:number,count:number,repeatQueue=false):number|null{if(count<=0||index<0||index>=count)return null;return index+1<count?index+1:repeatQueue?0:null;}

export function storyGroupKey(row:{author_id:string;community_id?:string|null}){return row.community_id?'c:'+row.community_id:'u:'+row.author_id;}
// Server order is newest first. Play each author's stories oldest first without interleaving other authors.
export function storySequence<T extends {author_id:string;community_id?:string|null}>(rows:readonly T[]):T[]{const groups=new Map<string,T[]>();for(const row of rows){const key=storyGroupKey(row),list=groups.get(key)||[];list.push(row);groups.set(key,list);}return Array.from(groups.values()).flatMap(list=>list.reverse());}
