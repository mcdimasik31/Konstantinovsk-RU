import React from 'react';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
type Glyph=React.ComponentProps<typeof MaterialCommunityIcons>['name'];
const icons={
 "link": "link-variant",
 "userPlus": "account-plus-outline",
 "userMinus": "account-minus-outline",
 "attachment": "paperclip",
 "emoji": "emoticon-outline",
 "mute": "bell-off-outline",
 "checks": "check-all",
 "down": "arrow-down",
 "play": "play",
 "pause": "pause",
 "home": "home-outline",
 "chat": "message-text-outline",
 "plus": "plus-circle-outline",
 "grid": "view-grid-outline",
 "user": "account-circle-outline",
 "search": "magnify",
 "bell": "bell-outline",
 "arrow": "chevron-right",
 "back": "arrow-left",
 "close": "close",
 "refresh": "refresh",
 "market": "shopping-outline",
 "jobs": "briefcase-outline",
 "events": "calendar-month-outline",
 "business": "storefront-outline",
 "places": "map-marker-outline",
 "help": "hand-heart-outline",
 "lost": "home-search-outline",
 "ideas": "lightbulb-outline",
 "communities": "account-group-outline",
 "edit": "pencil-outline",
 "image": "image-outline",
 "video": "video-outline",
 "send": "send-outline",
 "save": "bookmark-outline",
 "check": "check",
 "shield": "shield-check-outline",
 "trash": "trash-can-outline",
 "flag": "flag-outline",
 "reply": "reply-outline",
 "moon": "weather-night",
 "sun": "weather-sunny",
 "phone": "cellphone",
 "mic": "microphone-outline",
 "pin": "pin-outline",
 "lock": "lock-outline",
 "ban": "cancel",
 "info": "information-outline",
 "helpCircle": "help-circle-outline",
 "logout": "logout",
 "more": "dots-horizontal",
 "filter": "tune-variant",
 "share": "share-variant-outline",
 "heart": "heart-outline",
 "channel": "bullhorn-outline",
 "publicPage": "card-account-details-outline",
 "unlock": "lock-open-variant-outline",
 "locate": "crosshairs-gps"
} as const satisfies Record<string,Glyph>;
export type IconName=keyof typeof icons;
const activeIcons:Partial<Record<IconName,Glyph>>={"home":"home","chat":"message-text","user":"account-circle","grid":"view-grid","bell":"bell","heart":"heart","save":"bookmark","pin":"pin","communities":"account-group","plus":"plus-circle","image":"image","video":"video","lock":"lock","shield":"shield-check"};
export function Icon({name,color,size=22,filled=false}:{name:IconName;color:string;size?:number;filled?:boolean}){
 return <MaterialCommunityIcons name={filled?(activeIcons[name]||icons[name]):icons[name]} color={color} size={size}/>;
}
export function actionIcon(label:string):IconName|undefined{
 if(/^(←|Назад|Сервисы города$|Каталог$|Разделы управления$|Профиль$)/.test(label))return 'back';if(/^(＋|Создать|Новый чат|Что нового)/.test(label))return 'plus';if(/^(Обновить|Найти \/ обновить)/.test(label))return 'refresh';if(/^(Найти|Поиск|Скрыть поиск)/.test(label))return 'search';if(/^Закрыть/.test(label))return 'back';if(/^(Отмена|Отменить)/.test(label))return 'close';if(/^(Фото|Выбрать фотографию|Аватар|Обложка)/.test(label))return 'image';if(/^Видео/.test(label))return 'video';if(/^(Отправить|Опубликовать)/.test(label))return 'send';if(/^(Изменить|Редактировать)/.test(label))return 'edit';if(/^(Сохранено|В избранное|В избранном)/.test(label))return 'save';if(/^Удалить/.test(label))return 'trash';if(/^Жалоба/.test(label))return 'flag';if(/^Комментарии/.test(label))return 'chat';if(/^(Репост|Ответить)/.test(label))return 'reply';if(/^Администрирование/.test(label))return 'shield';if(/^(🎙|Записать)/.test(label))return 'mic';if(/^(Закрепить|Открепить)/.test(label))return 'pin';return undefined;
}
