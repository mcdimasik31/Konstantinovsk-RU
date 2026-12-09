export type ProfileContent={id:string;body:string;media:'none'|'image'|'video';media_key:string};
export function contentTitle(section:'all'|'image'|'video'){return section==='image'?'Фотографии':section==='video'?'Видео':'Публикация';}
export function contentMediaPaths(uid:string,p:ProfileContent):string[]{
 if(p.media==='none')return [];
 const base=uid+'/'+p.id+'/';
 return p.media==='image'?[base+'image.jpg',...[1,2,3,4].map(n=>base+'gallery-'+n+'.jpg')]:[base+'video.mp4'];
}
export function validContentEdit(p:ProfileContent,body:string){return body.length<=3000&&(p.media!=='none'||body.trim().length>0);}
