import React from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg,{G,Path} from 'react-native-svg';
type Glyph=React.ComponentProps<typeof Ionicons>['name'];
const icons={
  "link": "link-outline",
  "userPlus": "person-add-outline",
  "userMinus": "person-remove-outline",
  "attachment": "attach-outline",
  "emoji": "happy-outline",
  "mute": "notifications-off-outline",
  "checks": "checkmark-done-outline",
  "down": "chevron-down-outline",
  "play": "play-outline",
  "pause": "pause-outline",
  "home": "home-outline",
  "chat": "chatbubble-ellipses-outline",
  "plus": "add-circle-outline",
  "grid": "grid-outline",
  "user": "person-circle-outline",
  "search": "search-outline",
  "bell": "notifications-outline",
  "arrow": "chevron-forward-outline",
  "back": "arrow-back-outline",
  "close": "close-outline",
  "refresh": "refresh-outline",
  "market": "bag-handle-outline",
  "jobs": "briefcase-outline",
  "events": "calendar-outline",
  "business": "storefront-outline",
  "places": "location-outline",
  "help": "heart-circle-outline",
  "lost": "search-circle-outline",
  "ideas": "bulb-outline",
  "communities": "people-outline",
  "edit": "create-outline",
  "image": "image-outline",
  "video": "videocam-outline",
  "send": "send-outline",
  "save": "bookmark-outline",
  "check": "checkmark-outline",
  "shield": "shield-checkmark-outline",
  "trash": "trash-outline",
  "flag": "flag-outline",
  "reply": "arrow-undo-outline",
  "moon": "moon-outline",
  "sun": "sunny-outline",
  "phone": "phone-portrait-outline",
  "mic": "mic-outline",
  "pin": "pin-outline",
  "lock": "lock-closed-outline",
  "ban": "ban-outline",
  "info": "information-circle-outline",
  "helpCircle": "help-circle-outline",
  "logout": "log-out-outline",
  "more": "ellipsis-horizontal-outline",
  "filter": "options-outline",
  "share": "share-social-outline",
  "heart": "heart-outline",
  "channel": "megaphone-outline",
  "publicPage": "id-card-outline",
  "unlock": "lock-open-outline",
  "locate": "locate-outline",
  "archive": "archive-outline",
  "download": "download-outline"
} as const satisfies Record<string,Glyph>;
export type IconName=keyof typeof icons;
const activeIcons:Partial<Record<IconName,Glyph>>={"home":"home","chat":"chatbubble-ellipses","user":"person-circle","grid":"grid","bell":"notifications","heart":"heart","save":"bookmark","pin":"pin","communities":"people","plus":"add-circle","image":"image","video":"videocam","lock":"lock-closed","shield":"shield-checkmark"};
export function Icon({name,color,size=22,filled=false}:{name:IconName;color:string;size?:number;filled?:boolean}){
 if(name==='pin')return <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}><G rotation={35} originX={12} originY={12}><Path d="M8 3h8l-1 2v5l3 3v2H6v-2l3-3V5L8 3Z" fill={filled?color:'none'} stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round"/><Path d="M12 15v6" fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round"/></G></Svg>;
 return <Ionicons name={filled?(activeIcons[name]||icons[name]):icons[name]} color={color} size={size}/>;
}
export function actionIcon(label:string):IconName|undefined{
 if(/^(←|Назад|Сервисы города$|Каталог$|Разделы управления$|Профиль$)/.test(label))return 'back';if(/^(＋|Создать|Новый чат|Что нового)/.test(label))return 'plus';if(/^(Обновить|Найти \/ обновить)/.test(label))return 'refresh';if(/^(Найти|Поиск|Скрыть поиск)/.test(label))return 'search';if(/^Закрыть/.test(label))return 'back';if(/^(Отмена|Отменить)/.test(label))return 'close';if(/^(Фото|Выбрать фотографию|Аватар|Обложка)/.test(label))return 'image';if(/^Видео/.test(label))return 'video';if(/^(Отправить|Опубликовать)/.test(label))return 'send';if(/^(Изменить|Редактировать)/.test(label))return 'edit';if(/^(Сохранено|В избранное|В избранном)/.test(label))return 'save';if(/^Удалить/.test(label))return 'trash';if(/^Жалоба/.test(label))return 'flag';if(/^Комментарии/.test(label))return 'chat';if(/^(Репост|Ответить)/.test(label))return 'reply';if(/^Администрирование/.test(label))return 'shield';if(/^(🎙|Записать)/.test(label))return 'mic';if(/^(Закрепить|Открепить)/.test(label))return 'pin';return undefined;
}
