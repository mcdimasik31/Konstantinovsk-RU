package ru.konstantinovsk.webtest;
import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.hardware.biometrics.BiometricPrompt;
import android.net.Uri;
import android.os.*;
import android.util.Base64;
import android.webkit.WebView;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.io.*;
import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/** Origin-restricted messages, main frame only; never exposes arbitrary files or commands. */
final class NativeBridge {
 private static final String ORIGIN="https://appassets.androidplatform.net";
 private static final int CREDENTIAL=7101,PICK=7102,NOTIFY=7103,MEDIA=7104;
 private byte[] mediaBytes;private String mediaHandle;
 private static final int MIC=7105;private android.media.MediaRecorder recorder;private File voiceFile;private AlertDialog voiceDialog;private final Handler voiceTimer=new Handler(Looper.getMainLooper());private Runnable voiceLimit;private long voiceStarted;
 private static final int MAX_IMAGE=2*1024*1024;
 private final Activity activity;
 private final SessionVault vault;
 private final ExecutorService io=Executors.newSingleThreadExecutor();
 private Pending pending;
 private CancellationSignal biometric;
 private boolean closed=false;
 private static final class Pending {
  final String id,op;final JavaScriptReplyProxy reply;
  Pending(String id,String op,JavaScriptReplyProxy reply){this.id=id;this.op=op;this.reply=reply;}
 }
 NativeBridge(Activity activity,WebView web){
  this.activity=activity;vault=new SessionVault(activity);
  if(WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)){
   WebViewCompat.addWebMessageListener(web,"KonstaNative",Collections.singleton(ORIGIN),(v,m,origin,main,reply)->{
    if(closed||!main||!ORIGIN.equals(origin.toString())||v.getUrl()==null||!(v.getUrl().equals(ORIGIN+"/assets/index.html")||v.getUrl().startsWith(ORIGIN+"/assets/index.html#")))return;
    try{String raw=m.getData();if(raw==null||raw.length()>16000)return;JSONObject req=new JSONObject(raw);String id=req.getString("id");if(!id.matches("[0-9]{1,12}"))return;dispatch(new Pending(id,req.getString("op"),reply),req.optJSONObject("value"));}catch(Exception ignored){}
   });
  }
 }
 private KeyguardManager keyguard(){return (KeyguardManager)activity.getSystemService(Context.KEYGUARD_SERVICE);}
 private boolean secure(){return keyguard().isDeviceSecure();}
 private boolean permission(){return Build.VERSION.SDK_INT<33||activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED;}
 private JSONObject info() throws Exception{return new JSONObject().put("secure",secure()).put("saved",vault.has()).put("notifications",permission()&&((NotificationManager)activity.getSystemService(Context.NOTIFICATION_SERVICE)).areNotificationsEnabled()).put("version",BuildConfig.VERSION_NAME).put("configured",!BuildConfig.WEB_LAB_HOST.isEmpty());}
 private void result(Pending p,Object value,String error){
  if(closed)return;
  try{JSONObject out=new JSONObject().put("id",p.id).put("ok",error==null);if(error==null)out.put("value",value==null?JSONObject.NULL:value);else out.put("error",error);p.reply.postMessage(out.toString());}catch(Exception ignored){}
 }
 private void fail(Pending p,String text){result(p,null,text);}
 private void finish(Pending p,Object value,String error){if(pending!=p)return;pending=null;biometric=null;result(p,value,error);}
 private void dispatch(Pending p,JSONObject value){
  try{
   switch(p.op){
    case "info":result(p,info(),null);return;
    case "clear":cancelVoice();clearMedia();if(pending!=null&&pending.op.equals("restore")){Pending old=pending;finish(old,null,"Вход сброшен");if(biometric!=null)biometric.cancel();}vault.clear();result(p,true,null);return;
    case "save":
     if(!secure()||value==null){fail(p,"Настройте защиту экрана Android");return;}
     // First save is explicitly enabled in the login form; refreshes replace only this vault.
     vault.save(value);result(p,true,null);return;
    case "restore":
     if(!secure()||!vault.has()){fail(p,"Сохранённый вход недоступен");return;}
     if(pending!=null){fail(p,"Завершите предыдущее действие");return;}
     pending=p;authenticate(p);return;
    case "notifyPermission":
     if(permission()){result(p,info(),null);return;}
     if(pending!=null){fail(p,"Завершите предыдущее действие");return;}
     pending=p;activity.requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},NOTIFY);return;
    case "notifyTest":
     if(!permission()){fail(p,"Разрешите уведомления");return;}
     notifyTest();result(p,true,null);return;
    case "recordVoice":
     if(pending!=null){fail(p,"Завершите предыдущее действие");return;}
     pending=p;clearMedia();
     if(activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED)activity.requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},MIC);
     else voiceConfirm(p);return;
    case "pickVideo":case "pickAudio":
     if(pending!=null){fail(p,"Завершите предыдущее действие");return;}
     clearMedia();pending=p;Intent file=new Intent(Intent.ACTION_OPEN_DOCUMENT);file.addCategory(Intent.CATEGORY_OPENABLE);
     boolean video=p.op.equals("pickVideo");file.setType(video?"video/mp4":"audio/*");
     if(!video)file.putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"audio/mp4","audio/m4a","audio/x-m4a"});
     activity.startActivityForResult(file,MEDIA);return;
    case "readMedia":
     if(value==null||mediaBytes==null||!mediaHandle.equals(value.optString("handle"))){fail(p,"Файл недоступен");return;}
     int offset=value.getInt("offset"),count=value.getInt("count");
     if(offset<0||count<1||count>192*1024||offset>mediaBytes.length-count){fail(p,"Неверный диапазон");return;}
     result(p,Base64.encodeToString(mediaBytes,offset,count,Base64.NO_WRAP),null);return;
    case "clearMedia":
     if(value!=null&&mediaHandle!=null&&mediaHandle.equals(value.optString("handle")))clearMedia();result(p,true,null);return;
    case "pickImage":
     if(pending!=null){fail(p,"Завершите предыдущее действие");return;}
     pending=p;Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT);intent.addCategory(Intent.CATEGORY_OPENABLE);intent.setType("image/*");intent.putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"image/jpeg","image/png","image/webp"});activity.startActivityForResult(intent,PICK);return;
    default:fail(p,"Действие недоступно");
   }
  }catch(Exception err){if(pending==p)finish(p,null,"Не удалось выполнить действие Android");else fail(p,"Не удалось выполнить действие Android");}
 }
 private void voiceConfirm(Pending p){
  if(closed||pending!=p)return;
  voiceDialog=new AlertDialog.Builder(activity).setTitle("Голосовое сообщение").setMessage("Запись с микрофона до 60 секунд. Файл останется черновиком, пока вы не отправите его.").setPositiveButton("Начать запись",(d,w)->{voiceDialog=null;startVoice(p);}).setNegativeButton("Отмена",(d,w)->{voiceDialog=null;finish(p,null,"Запись отменена");}).setOnCancelListener(d->{voiceDialog=null;finish(p,null,"Запись отменена");}).create();voiceDialog.show();
 }
 private void startVoice(Pending p){
  if(closed||pending!=p)return;
  try{
   voiceFile=File.createTempFile("voice-",".m4a",activity.getCacheDir());
   recorder=Build.VERSION.SDK_INT>=31?new android.media.MediaRecorder(activity):new android.media.MediaRecorder();
   recorder.setAudioSource(android.media.MediaRecorder.AudioSource.MIC);recorder.setOutputFormat(android.media.MediaRecorder.OutputFormat.MPEG_4);recorder.setAudioEncoder(android.media.MediaRecorder.AudioEncoder.AAC);recorder.setAudioChannels(1);recorder.setAudioSamplingRate(44100);recorder.setAudioEncodingBitRate(64000);recorder.setOutputFile(voiceFile.getAbsolutePath());recorder.prepare();recorder.start();voiceStarted=android.os.SystemClock.elapsedRealtime();
   voiceDialog=new AlertDialog.Builder(activity).setTitle("Идёт запись").setMessage("Микрофон включён. Максимум 60 секунд.").setPositiveButton("Готово",(d,w)->{voiceDialog=null;finishVoice(p,true);}).setNegativeButton("Отменить",(d,w)->{voiceDialog=null;finishVoice(p,false);}).setOnCancelListener(d->{voiceDialog=null;finishVoice(p,false);}).create();voiceDialog.show();
   voiceLimit=()->finishVoice(p,true);voiceTimer.postDelayed(voiceLimit,60000);
  }catch(Exception err){finishVoice(p,false);}
 }
 private void finishVoice(Pending p,boolean keep){
  if(pending!=p)return;
  if(voiceLimit!=null)voiceTimer.removeCallbacks(voiceLimit);voiceLimit=null;
  AlertDialog dialog=voiceDialog;voiceDialog=null;if(dialog!=null)dialog.dismiss();
  android.media.MediaRecorder r=recorder;recorder=null;boolean ok=keep&&r!=null&&android.os.SystemClock.elapsedRealtime()-voiceStarted>=500;
  if(r!=null){try{r.stop();}catch(Exception err){ok=false;}finally{try{r.release();}catch(Exception ignored){}}}
  File file=voiceFile;voiceFile=null;
  try{
   if(!ok||file==null||file.length()<16||file.length()>5*1024*1024){finish(p,null,"Запись отменена или слишком короткая");return;}
   ByteArrayOutputStream bytes=new ByteArrayOutputStream();
   try(InputStream in=new FileInputStream(file)){byte[] buffer=new byte[32768];int len;while((len=in.read(buffer))!=-1){if(bytes.size()+len>5*1024*1024)throw new IOException();bytes.write(buffer,0,len);}}
   byte[] content=bytes.toByteArray();if(content.length<16||content[4]!='f'||content[5]!='t'||content[6]!='y'||content[7]!='p')throw new IOException();
   clearMedia();mediaBytes=content;mediaHandle=java.util.UUID.randomUUID().toString();finish(p,new JSONObject().put("handle",mediaHandle).put("size",content.length).put("mime","audio/mp4"),null);
  }catch(Exception err){clearMedia();finish(p,null,"Не удалось подготовить запись");}finally{if(file!=null)file.delete();}
 }
 void cancelVoice(){Pending p=pending;if(p!=null&&p.op.equals("recordVoice"))finishVoice(p,false);}
 void background(){if(recorder!=null||voiceDialog!=null)cancelVoice();}
 private void clearMedia(){if(mediaBytes!=null)java.util.Arrays.fill(mediaBytes,(byte)0);mediaBytes=null;mediaHandle=null;}
 private void authenticate(Pending p){
  try{
   if(Build.VERSION.SDK_INT>=30){
    biometric=new CancellationSignal();
    new BiometricPrompt.Builder(activity).setTitle("Восстановление входа").setSubtitle("Подтвердите личность для тестового аккаунта").setAllowedAuthenticators(android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_STRONG|android.hardware.biometrics.BiometricManager.Authenticators.DEVICE_CREDENTIAL).build().authenticate(biometric,activity.getMainExecutor(),new BiometricPrompt.AuthenticationCallback(){
      @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result){restored(p);}
      @Override public void onAuthenticationError(int code,CharSequence error){finish(p,null,"Подтверждение отменено или недоступно");}
    });
   }else{
    Intent challenge=keyguard().createConfirmDeviceCredentialIntent("Восстановление входа","Подтвердите PIN, пароль или графический ключ");if(challenge==null){finish(p,null,"Нет защиты экрана");return;}activity.startActivityForResult(challenge,CREDENTIAL);
   }
  }catch(Exception err){finish(p,null,"Подтверждение недоступно");}
 }
 private void restored(Pending p){if(pending!=p||closed)return;try{JSONObject value=vault.load();if(value==null)throw new IllegalStateException();finish(p,value,null);}catch(Exception err){finish(p,null,"Сохранённый сеанс недоступен. Войдите заново.");}}
 private void notifyTest(){
  NotificationManager nm=(NotificationManager)activity.getSystemService(Context.NOTIFICATION_SERVICE);
  if(!nm.areNotificationsEnabled())throw new IllegalStateException("Notifications disabled");
  String channel="web_lab_test";
  if(Build.VERSION.SDK_INT>=26)nm.createNotificationChannel(new NotificationChannel(channel,"Тестовые уведомления Web Lab",NotificationManager.IMPORTANCE_DEFAULT));
  if(Build.VERSION.SDK_INT>=26&&nm.getNotificationChannel(channel).getImportance()==NotificationManager.IMPORTANCE_NONE)throw new IllegalStateException("Channel disabled");
  Intent open=new Intent(activity,MainActivity.class);PendingIntent pi=PendingIntent.getActivity(activity,0,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  Notification.Builder b=Build.VERSION.SDK_INT>=26?new Notification.Builder(activity,channel):new Notification.Builder(activity);
  nm.notify(7103,b.setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle("Константиновск Web Lab").setContentText("Локальное тестовое уведомление").setContentIntent(pi).setAutoCancel(true).build());
 }
 boolean activityResult(int code,int result,Intent data){
  Pending p=pending;if(p==null)return false;
  if(code==CREDENTIAL&&p.op.equals("restore")){if(result==Activity.RESULT_OK)restored(p);else finish(p,null,"Подтверждение отменено");return true;}
  if(code==MEDIA&&(p.op.equals("pickVideo")||p.op.equals("pickAudio"))){
   if(result!=Activity.RESULT_OK||data==null||data.getData()==null){finish(p,null,"Выбор отменён");return true;}
   Uri uri=data.getData();if(!"content".equals(uri.getScheme())){finish(p,null,"Недопустимый источник");return true;}
   final boolean video=p.op.equals("pickVideo");final int limit=(video?20:5)*1024*1024;
   io.execute(()->{try{
    String type=activity.getContentResolver().getType(uri);
    if(video?!"video/mp4".equals(type):!("audio/mp4".equals(type)||"audio/m4a".equals(type)||"audio/x-m4a".equals(type)))throw new IOException();
    ByteArrayOutputStream bytes=new ByteArrayOutputStream();
    try(InputStream in=activity.getContentResolver().openInputStream(uri)){if(in==null)throw new IOException();byte[] buffer=new byte[32768];int len;while((len=in.read(buffer))!=-1){if(bytes.size()+len>limit)throw new IOException();bytes.write(buffer,0,len);}}
    byte[] content=bytes.toByteArray();if(content.length<16||content[4]!='f'||content[5]!='t'||content[6]!='y'||content[7]!='p')throw new IOException();
    // Require a decodable track of the expected kind. No filesystem path crosses the bridge.
    android.media.MediaExtractor extractor=new android.media.MediaExtractor();boolean found=false,hasVideo=false;
    try{extractor.setDataSource(activity,uri,null);for(int i=0;i<extractor.getTrackCount();i++){String track=extractor.getTrackFormat(i).getString(android.media.MediaFormat.KEY_MIME);if(track!=null){if(track.startsWith("video/"))hasVideo=true;if(track.startsWith(video?"video/":"audio/"))found=true;}}}finally{extractor.release();}
    if(!found||(!video&&hasVideo))throw new IOException();
    String handle=java.util.UUID.randomUUID().toString();JSONObject out=new JSONObject().put("handle",handle).put("size",content.length).put("mime",video?"video/mp4":"audio/mp4");
    activity.runOnUiThread(()->{if(closed||pending!=p){java.util.Arrays.fill(content,(byte)0);return;}clearMedia();mediaBytes=content;mediaHandle=handle;finish(p,out,null);});
   }catch(Exception err){activity.runOnUiThread(()->finish(p,null,video?"Выберите MP4 до 20 МБ":"Выберите M4A до 5 МБ"));}});return true;
  }
  if(code==PICK&&p.op.equals("pickImage")){
   if(result!=Activity.RESULT_OK||data==null||data.getData()==null){finish(p,null,"Выбор отменён");return true;}
   Uri uri=data.getData();if(!"content".equals(uri.getScheme())){finish(p,null,"Недопустимый источник");return true;}
   io.execute(()->{try{
    String type=activity.getContentResolver().getType(uri);if(!"image/jpeg".equals(type)&&!"image/png".equals(type)&&!"image/webp".equals(type))throw new IOException();
    ByteArrayOutputStream bytes=new ByteArrayOutputStream();
    try(InputStream in=activity.getContentResolver().openInputStream(uri)){if(in==null)throw new IOException();byte[] buffer=new byte[8192];int n;while((n=in.read(buffer))!=-1){if(bytes.size()+n>MAX_IMAGE)throw new IOException();bytes.write(buffer,0,n);}}
    byte[] image=bytes.toByteArray();if(image.length==0)throw new IOException();
    android.graphics.BitmapFactory.Options opts=new android.graphics.BitmapFactory.Options();opts.inJustDecodeBounds=true;android.graphics.BitmapFactory.decodeByteArray(image,0,image.length,opts);
    if(opts.outWidth<1||opts.outHeight<1||(long)opts.outWidth*opts.outHeight>16000000L||!type.equals(opts.outMimeType))throw new IOException();
    JSONObject out=new JSONObject().put("mime",type).put("size",image.length).put("base64",Base64.encodeToString(image,Base64.NO_WRAP));
    activity.runOnUiThread(()->finish(p,out,null));
   }catch(Exception err){activity.runOnUiThread(()->finish(p,null,"Выберите JPEG, PNG или WebP до 2 МБ и 16 Мп"));}});return true;
  }
  return false;
 }
 boolean permissionResult(int code){Pending p=pending;if(code==MIC&&p!=null&&p.op.equals("recordVoice")){if(activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED)voiceConfirm(p);else finish(p,null,"Доступ к микрофону не разрешён");return true;}if(code!=NOTIFY||p==null||!p.op.equals("notifyPermission"))return false;try{finish(p,info(),null);}catch(Exception err){finish(p,null,"Не удалось проверить разрешение");}return true;}
 void close(){cancelVoice();clearMedia();closed=true;pending=null;if(biometric!=null)biometric.cancel();io.shutdownNow();}
}
