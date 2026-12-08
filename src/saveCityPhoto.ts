import * as MediaLibrary from 'expo-media-library';
import {File,Paths} from 'expo-file-system';
import * as Crypto from 'expo-crypto';
export async function saveCityPhoto(url:string,stillOpen:()=>boolean){
 if(!/^https:\/\/[^\s]+$/.test(url))throw Error('Фото недоступно.');
 const p=await MediaLibrary.requestPermissionsAsync(true,[]);
 if(!p.granted)throw Error('Разрешите сохранение фотографий в настройках устройства.');
 if(!stillOpen())return false;
 const target=new File(Paths.cache,'kr-city-'+Crypto.randomUUID()+'.jpg');
 try{
  const file=await File.downloadFileAsync(url,target);
  if(!file.size||file.size>5242880)throw Error('Некорректный размер фотографии.');
  const bytes=new Uint8Array(await file.arrayBuffer());if(bytes[0]!==255||bytes[1]!==216||bytes[2]!==255)throw Error('Неверный формат фотографии.');
  if(!stillOpen())return false;
  await MediaLibrary.saveToLibraryAsync(file.uri);
  return true;
 }finally{try{if(target.exists)target.delete();}catch{}}
}
