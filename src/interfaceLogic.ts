// Remove only known decorative duplicates from action labels, never arbitrary user text.
export function actionLabel(label:string):string {
 return label.replace(/^←\s+(?=(?:Назад|Профиль|Сервисы города|Каталог|Разделы управления)(?:\s|$))/u,'')
 .replace(/^[＋+]\s*(?=Создать(?:\s|$))/u,'')
 .replace(/^🎙\uFE0F?\s+(?=Записать(?:\s|$))/u,'')
 .replace(/^(Далее)\s+→$/u,'$1')
 .replace(/^(Что нового у тебя\?)\s+[＋+]$/u,'$1');
}
export function categoryIndicator(selected:boolean|undefined,navigate:boolean):'check'|'arrow'|null{
 if(selected!==undefined)return selected?'check':null;
 return navigate?'arrow':null;
}
