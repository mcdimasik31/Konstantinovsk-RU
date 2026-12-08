import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import {File} from 'expo-file-system';
import {calendarHtml} from './cityProLogic';
export async function exportCalendar(month:string,rows:{title:string;event_date:string;address:string}[]){
 if(!rows.length)throw Error('Нет мероприятий для экспорта.');
 if(!await Sharing.isAvailableAsync())throw Error('На устройстве недоступна отправка файлов.');
 const result=await Print.printToFileAsync({html:calendarHtml(month,rows)});
 try{await Sharing.shareAsync(result.uri,{mimeType:'application/pdf',dialogTitle:'Сохранить или отправить афишу'});}
 finally{try{const file=new File(result.uri);if(file.exists)file.delete();}catch{}}
}
