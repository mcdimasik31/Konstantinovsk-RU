import React from 'react';
import Svg,{Path} from 'react-native-svg';
const paths={
 home:'M3 10.5 12 3l9 7.5V21h-6v-7H9v7H3z',
 chat:'M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.5-4A8.5 8.5 0 1 1 21 11.5Z',
 plus:'M12 5v14M5 12h14',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 user:'M20 21v-2a7 7 0 0 0-7-7h-2a7 7 0 0 0-7 7v2M12 9a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
 search:'M10.5 18a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15ZM16 16l5 5',
 bell:'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4',
 arrow:'M9 18l6-6-6-6',
 back:'M19 12H5m7-7-7 7 7 7',
 close:'m6 6 12 12M18 6 6 18',
 refresh:'M20 11a8 8 0 1 0-2 6M20 4v7h-7',
 market:'M5 8h14l2 13H3L5 8Zm3 0V6a4 4 0 0 1 8 0v2',
 jobs:'M3 7h18v13H3zM8 7V4h8v3M3 12l9 3 9-3M12 13v4',
 events:'M3 5h18v16H3zM7 3v4M17 3v4M3 10h18M8 14h2m4 0h2m-8 4h2',
 business:'M3 9l2-6h14l2 6M3 9v2a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0V9M5 14v7h14v-7M10 21v-6h4v6',
 places:'M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 0 1 16 0ZM12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
 help:'M20.8 4.8a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.4a5.5 5.5 0 0 0 0-7.8Z',
 lost:'M4 20h16M6 17V8l6-5 6 5v9M9 17v-6h6v6',
 ideas:'M9 18h6M10 22h4M8 15a7 7 0 1 1 8 0l-1 2H9z',
 communities:'M16 21v-2a5 5 0 0 0-5-5H8a5 5 0 0 0-5 5v2M9.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM17 4a4 4 0 0 1 0 8m1 3a5 5 0 0 1 3 4v2',
 edit:'m4 16-1 5 5-1L21 7l-4-4L4 16Zm10-9 4 4',
 image:'M3 3h18v18H3zM3 17l6-6 4 4 3-3 5 5M15 7h.01',
 video:'M3 5h13v14H3zM16 10l5-3v10l-5-3',
 send:'m3 3 18 9-18 9 4-9-4-9Zm4 9h14',
 save:'M6 3h12v18l-6-4-6 4z',
 check:'m5 12 4 4L19 6',
 shield:'M12 3 3 7v5c0 5 4 8 9 10 5-2 9-5 9-10V7l-9-4Zm-4 9 3 3 5-6',
 trash:'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 7v5m4-5v5',
 flag:'M5 22V3h13l-2 5 2 5H5',
 reply:'M9 5 3 11l6 6v-4h5a6 6 0 0 1 6 6v-4a6 6 0 0 0-6-6H9z',
 moon:'M20 15a9 9 0 0 1-11-11 9 9 0 1 0 11 11Z',
 sun:'M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z',
 phone:'M7 2h10v20H7zM10 19h4',
 mic:'M9 3h6v11H9zM5 10v3a7 7 0 0 0 14 0v-3m-7 10v2m-4 0h8',
 pin:'M8 3h8l-1 7 4 4H5l4-4-1-7Zm4 11v8',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3',
 ban:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM5 5l14 14',
 info:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 11v6M12 7h.01',
 helpCircle:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM9 9a3 3 0 1 1 5 2c-2 1-2 2-2 3M12 18h.01',
 logout:'M10 3H4v18h6M10 12h11m-4-4 4 4-4 4',
 more:'M5 12h.01M12 12h.01M19 12h.01',
 filter:'M4 6h16M7 12h10M10 18h4',
 share:'M12 16V3m-5 5 5-5 5 5M5 13v8h14v-8',
 heart: 'M20.8 4.8a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.4a5.5 5.5 0 0 0 0-7.8Z'
} as const;
export type IconName=keyof typeof paths;
const filledPaths:Partial<Record<IconName,string>>={home:'M3 10.5 12 3l9 7.5V21h-6v-7H9v7H3z',grid:paths.grid,market:'M7 8V6a5 5 0 0 1 10 0v2h3l2 13H2L4 8zm2 0h6V6a3 3 0 0 0-6 0z',chat:paths.chat,user:'M12 11a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM3 21v-2a7 7 0 0 1 7-7h4a7 7 0 0 1 7 7v2z'};
export function Icon({name,color,size=22,filled=false}:{name:IconName;color:string;size?:number;filled?:boolean}){const solid=filled?filledPaths[name]:undefined;return <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}><Path d={solid||paths[name]} fill={solid?color:'none'} fillRule="evenodd" stroke={solid?'none':color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"/></Svg>;}
export function actionIcon(label:string):IconName|undefined{
 if(/^(←|Назад|Сервисы города$|Каталог$|Разделы управления$|Профиль$)/.test(label))return 'back';if(/^(＋|Создать|Новый чат|Что нового)/.test(label))return 'plus';if(/^(Обновить|Найти \/ обновить)/.test(label))return 'refresh';if(/^(Найти|Поиск|Скрыть поиск)/.test(label))return 'search';if(/^(Закрыть|Отмена|Отменить)/.test(label))return 'close';if(/^(Фото|Выбрать фотографию|Аватар|Обложка)/.test(label))return 'image';if(/^Видео/.test(label))return 'video';if(/^(Отправить|Опубликовать)/.test(label))return 'send';if(/^(Изменить|Редактировать)/.test(label))return 'edit';if(/^(Сохранено|В избранное|В избранном)/.test(label))return 'save';if(/^Удалить/.test(label))return 'trash';if(/^Жалоба/.test(label))return 'flag';if(/^Комментарии/.test(label))return 'chat';if(/^(Репост|Ответить)/.test(label))return 'reply';if(/^Администрирование/.test(label))return 'shield';if(/^(🎙|Записать)/.test(label))return 'mic';if(/^(Закрепить|Открепить)/.test(label))return 'pin';return undefined;
}
