import * as Notifications from 'expo-notifications';
import {reminderTime} from './cityProLogic';
const prefix='kr-event-';
const identifier=(uid:string,id:string)=>prefix+uid+'-'+id;
export async function eventReminder(uid:string,id:string){return (await Notifications.getAllScheduledNotificationsAsync()).some(n=>n.identifier===identifier(uid,id));}
export async function cancelEventReminder(uid:string,id:string){await Notifications.cancelScheduledNotificationAsync(identifier(uid,id));}
export async function clearEventReminders(){for(const n of await Notifications.getAllScheduledNotificationsAsync())if(n.identifier.startsWith(prefix))await Notifications.cancelScheduledNotificationAsync(n.identifier);}
export async function scheduleEventReminder(uid:string,id:string,day:string){
 const date=reminderTime(day);if(!Number.isFinite(date)||date<=Date.now())throw Error('Напоминание накануне уже недоступно.');
 await Notifications.setNotificationChannelAsync('events',{name:'Напоминания афиши',importance:Notifications.AndroidImportance.DEFAULT});
 let p=await Notifications.getPermissionsAsync();if(!p.granted)p=await Notifications.requestPermissionsAsync();if(!p.granted)throw Error('Разрешите уведомления Android.');
 await cancelEventReminder(uid,id);
 await Notifications.scheduleNotificationAsync({identifier:identifier(uid,id),content:{title:'КОНСТАНТИНОВСК.RU',body:'Проверьте сохранённое мероприятие в афише: дата и программа могут измениться.'},trigger:{type:Notifications.SchedulableTriggerInputTypes.DATE,date,channelId:'events'}});
}
