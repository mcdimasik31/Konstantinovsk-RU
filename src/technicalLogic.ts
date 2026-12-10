export const APP_VERSION='1.0.0';
export const APP_STAGE='Release';
export const APP_VERSION_LABEL=APP_VERSION+' '+APP_STAGE;
export const badgeCount=(n:number)=>n>99?'99+':n>0?String(n):'';
export function newerVersion(remote:unknown,local=APP_VERSION):boolean{
 if(typeof remote!=='string'||!/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(remote)||!/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(local))return false;
 const a=remote.split('.').map(Number),b=local.split('.').map(Number);for(let i=0;i<3;i++){if(a[i]!==b[i])return a[i]>b[i];}return false;
}
export function trustedDistributionLink(url:unknown):url is string{
 if(typeof url!=='string'||url.length>500||/[\s\\]/.test(url))return false;
 if(/^https:\/\/(?:max\.ru|web\.max\.ru)\/[A-Za-z0-9_/?=&.%~-]+$/.test(url))return !/%(?:2e|2f|5c)|(?:^|\/)\.{1,2}(?:\/|$)/i.test(url);
 if(!/^https:\/\/github\.com\/mcdimasik31\/Konstantinovsk-RU\/releases(?:\/(?:latest|tag\/[A-Za-z0-9._-]+|download\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+))?$/.test(url))return false;
 return !/(?:^|\/)\.{1,2}(?:\/|$)/.test(url);
}
export function isNetworkError(e:unknown):boolean{
 const x=e as {message?:unknown;name?:unknown;code?:unknown;status?:unknown}|null;return !!x&&(x.name==='AuthRetryableFetchError'||x.status===0||x.status===503||typeof x.message==='string'&&/network request failed|failed to fetch|fetch failed|network error|timed? out/i.test(x.message));
}

// Preserve references when an RPC returns the same JSON snapshot.
export function stableSnapshot<T>(previous:T,next:T):T{return previous===next||JSON.stringify(previous)===JSON.stringify(next)?previous:next;}

export function trustedApkLink(url:unknown):url is string{return trustedDistributionLink(url)&&/^https:\/\/github\.com\/mcdimasik31\/Konstantinovsk-RU\/releases\/download\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+\.apk$/.test(url);}

export const MAX_APK_BYTES=400*1024*1024;
export function validApkSize(size:unknown){return typeof size==='number'&&Number.isSafeInteger(size)&&size>=1024&&size<=MAX_APK_BYTES;}
export function validApkHeader(value:unknown){return value==='UEsDBA==';}
export function sameUpdateTarget(a:{version:string;url:unknown},b:{version:string;url:unknown}){return a.version===b.version&&a.url===b.url&&newerVersion(a.version)&&trustedApkLink(a.url);}
