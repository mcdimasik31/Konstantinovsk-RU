export const APP_VERSION='0.9.28';
export const badgeCount=(n:number)=>n>99?'99+':n>0?String(n):'';
export function newerVersion(remote:unknown,local=APP_VERSION):boolean{
 if(typeof remote!=='string'||!/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(remote)||!/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(local))return false;
 const a=remote.split('.').map(Number),b=local.split('.').map(Number);for(let i=0;i<3;i++){if(a[i]!==b[i])return a[i]>b[i];}return false;
}
export function trustedDistributionLink(url:unknown):url is string{
 return typeof url==='string'&&url.length<=500&&(/^https:\/\/(?:max\.ru|web\.max\.ru)\/[A-Za-z0-9_/?=&.%~-]+$/.test(url)||/^https:\/\/github\.com\/mcdimasik31\/Konstantinovsk-RU\/releases(?:\/[A-Za-z0-9_/?=&.%~-]+)?$/.test(url));
}
export function isNetworkError(e:unknown):boolean{
 const x=e as {message?:unknown;name?:unknown;code?:unknown;status?:unknown}|null;return !!x&&(x.name==='AuthRetryableFetchError'||x.status===0||x.status===503||typeof x.message==='string'&&/network request failed|failed to fetch|fetch failed|network error|timed? out/i.test(x.message));
}

// Preserve references when an RPC returns the same JSON snapshot.
export function stableSnapshot<T>(previous:T,next:T):T{return previous===next||JSON.stringify(previous)===JSON.stringify(next)?previous:next;}

export function trustedApkLink(url:unknown):url is string{return typeof url==='string'&&url.length<=500&&/^https:\/\/github\.com\/mcdimasik31\/Konstantinovsk-RU\/releases\/download\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+\.apk$/.test(url);}
