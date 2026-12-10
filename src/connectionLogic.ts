export type Reachability={isConnected:boolean|null;isInternetReachable:boolean|null;type:string};
export function connectionState(previous:{offline:boolean;network:string},next:Reachability){
 const offline=next.isConnected===false||next.isInternetReachable===false?true:next.isConnected===true&&next.isInternetReachable===true?false:previous.offline;
 return {offline,network:next.type||'unknown'};
}
export function operationError(error:unknown,fallback='Не удалось выполнить действие. Повторите попытку.'){
 const e=(error&&typeof error==='object'?error:{}) as {code?:string;message?:string;status?:number;name?:string};
 const m=e.message||'';
 if(e.name==='AbortError'||e.name==='AuthRetryableFetchError'||e.status===0||/network request failed|failed to fetch|fetch failed|network error|timed? out/i.test(m))return 'Связь с сервером прервана. Проверьте подключение и результат действия перед повтором.';
 if(e.code==='PGRST202'||e.code==='42883'||e.code==='42P01')return 'Эта функция пока недоступна на сервере. Проверьте обновления базы данных.';
 if(e.code==='42501'||e.status===401||e.status===403)return 'Действие недоступно для текущего аккаунта. Проверьте права и авторизацию.';
 if(e.status===429||e.code==='over_request_rate_limit')return 'Слишком много запросов. Повторите позже.';
 if(typeof e.status==='number'&&e.status>=500)return 'Сервер временно недоступен. Проверьте результат действия перед повтором.';
 return fallback;
}
