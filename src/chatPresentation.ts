import type {PendingText} from './outboxLogic';
export type AcceptedText=PendingText&{messageId:string;acceptedAt:number};
export function visibleOutgoing(items:PendingText[],accepted:AcceptedText[],chat:string,serverIds:ReadonlySet<string>,now:number){
 const delivered=accepted.filter(x=>x.chat===chat&&!serverIds.has(x.messageId)&&now-x.acceptedAt<30000);
 const requests=new Set(accepted.filter(x=>x.chat===chat).map(x=>x.id));
 return [...items.filter(x=>x.chat===chat&&!requests.has(x.id)),...delivered].sort((a,b)=>a.created-b.created);
}
export function acknowledgeAccepted(items:AcceptedText[],chat:string,serverIds:ReadonlySet<string>,started:number){
 return items.filter(x=>x.chat!==chat||(!serverIds.has(x.messageId)&&x.acceptedAt>=started));
}
export function chatSnapshotKey(id:string){return 'chat-history:'+id;}
