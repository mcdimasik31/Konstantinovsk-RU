export type Post = { id: string; author: string; body: string; liked: boolean; likes: number; saved: boolean; category: 'Новости' | 'Жители'; comments: string[] };
export const initialPosts: Post[] = [{id:'welcome', author:'КОНСТАНТИНОВСК.RU', body:'Добро пожаловать! Здесь жители смогут делиться историями, узнавать новости и общаться. Это демонстрационная публикация.', liked:false, likes:0, saved:false, category:'Новости', comments:[]}];
export function toggleLike(posts: Post[], id: string): Post[] { return posts.map(p=>p.id===id?{...p, liked:!p.liked, likes:Math.max(0,p.likes+(p.liked?-1:1))}:p); }
export function toggleSaved(posts: Post[], id: string): Post[] { return posts.map(p=>p.id===id?{...p,saved:!p.saved}:p); }
export function addPost(posts: Post[], id: string, body: string): Post[] { const text=body.trim(); return !text || text.length>3000 || posts.some(p=>p.id===id)?posts:[{id,author:'Вы (демо)',body:text,liked:false,likes:0,saved:false,category:'Жители',comments:[]},...posts]; }
export function addComment(posts: Post[], id: string, value: string): Post[] { const text=value.trim(); return !text || text.length>500?posts:posts.map(p=>p.id===id?{...p,comments:[...p.comments,text]}:p); }
export function filterPosts(posts: Post[], category: 'Все'|'Новости'|'Жители'|'Сохранённые', query: string): Post[] { const q=query.trim().toLocaleLowerCase('ru'); return posts.filter(p=>(category==='Все'||(category==='Сохранённые'?p.saved:p.category===category))&&(!q||`${p.author} ${p.body}`.toLocaleLowerCase('ru').includes(q))); }

// Server ordering is authoritative, including moderator-pinned entries.
export function mergeFeedPages<T extends {id:string}>(previous:T[],next:T[]):T[]{return Array.from(new Map([...previous,...next].map(p=>[p.id,p])).values());}
export function normalizeFeedQuery(raw:string):string{return raw.trim().replace(/^@+/,'').trim().slice(0,100);}
// Limit background work to five pages; deeper history requires explicit refresh.
export function feedRefreshOffsets(offset:number):number[]{if(!Number.isInteger(offset)||offset<0||offset%20!==0||offset>80)return [];return Array.from({length:offset/20+1},(_,i)=>i*20);}
export function feedEmptyMessage(section:string,filtered:boolean):{title:string;description:string}{
 if(filtered)return {title:'Ничего не найдено',description:'Измените запрос или сбросьте фильтры.'};
 if(section==='saved')return {title:'Нет сохранённых записей',description:'Сохраняйте интересные публикации, чтобы вернуться к ним позже.'};
 if(section==='following')return {title:'Нет записей от подписок',description:'Подпишитесь на интересных авторов городских новостей.'};
 if(section==='mine')return {title:'Нет ваших городских публикаций',description:'Личные записи доступны в вашем профиле.'};
 return {title:'Здесь пока тихо',description:'Новые городские новости появятся в этой ленте.'};
}
