export type ThemePreference='system'|'dark'|'light';
export type Colors={bg:string;card:string;text:string;muted:string;line:string;accent:string;inverse:string;soft:string;subtle:string;dark:boolean};
export const darkColors:Colors={bg:'#09090B',card:'#151518',text:'#F7F7F8',muted:'#A4A4AE',line:'#2B2B30',accent:'#F5F5F6',inverse:'#101013',soft:'#232328',subtle:'#1B1B20',dark:true};
export const lightColors:Colors={bg:'#F4F4F6',card:'#FFFFFF',text:'#18181B',muted:'#62626D',line:'#DEDEE4',accent:'#18181B',inverse:'#FFFFFF',soft:'#EBEBEF',subtle:'#F6F6F8',dark:false};
export const isTheme=(value:unknown):value is ThemePreference=>value==='system'||value==='dark'||value==='light';
export function resolveTheme(pref:ThemePreference,system:string|null|undefined):Colors{return pref==='dark'||(pref==='system'&&system!=='light')?darkColors:lightColors;}
export function initials(value:string):string{return value.trim().split(/\s+/).filter(Boolean).slice(0,2).map(p=>Array.from(p)[0]?.toUpperCase()||'').join('')||'К';}

export function validAccent(value:unknown):value is string{return typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);}
export function accentColors(c:Colors,value:string):Colors{if(!validAccent(value))return c;const rgb=[1,3,5].map(i=>parseInt(value.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4));const l=rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;return {...c,accent:value,inverse:l>.179?'#000000':'#FFFFFF'};}
export function hsvHex(h:number,s:number,v:number){const a=Math.max(0,Math.min(1,s)),b=Math.max(0,Math.min(1,v));const f=(n:number)=>{const k=(n+((h%360+360)%360)/60)%6;return Math.round(255*(b-b*a*Math.max(0,Math.min(k,4-k,1)))).toString(16).padStart(2,'0');};return '#'+f(5)+f(3)+f(1);}
