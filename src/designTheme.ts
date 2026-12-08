export type ThemePreference='system'|'dark'|'light';
export type Colors={bg:string;card:string;text:string;muted:string;line:string;accent:string;inverse:string;soft:string;subtle:string;dark:boolean};
export const darkColors:Colors={bg:'#09090B',card:'#151518',text:'#F7F7F8',muted:'#A4A4AE',line:'#2B2B30',accent:'#F5F5F6',inverse:'#101013',soft:'#232328',subtle:'#1B1B20',dark:true};
export const lightColors:Colors={bg:'#F4F4F6',card:'#FFFFFF',text:'#18181B',muted:'#62626D',line:'#DEDEE4',accent:'#18181B',inverse:'#FFFFFF',soft:'#EBEBEF',subtle:'#F6F6F8',dark:false};
export const isTheme=(value:unknown):value is ThemePreference=>value==='system'||value==='dark'||value==='light';
export function resolveTheme(pref:ThemePreference,system:string|null|undefined):Colors{return pref==='dark'||(pref==='system'&&system!=='light')?darkColors:lightColors;}
export function initials(value:string):string{return value.trim().split(/\s+/).filter(Boolean).slice(0,2).map(p=>Array.from(p)[0]?.toUpperCase()||'').join('')||'К';}
