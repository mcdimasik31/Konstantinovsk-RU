package ru.konstantinovsk.webtest;
import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

/** Only a refresh token and its account ID, encrypted at rest; scoped to the test host. */
final class SessionVault {
 private static final String ALIAS="konsta_web_lab_session_v1",ENTRY="encrypted";
 private final SharedPreferences prefs;
 private final String host;
 SessionVault(Context c){prefs=c.getSharedPreferences("web_lab_vault",Context.MODE_PRIVATE);host=BuildConfig.WEB_LAB_HOST;}
 private KeyStore store() throws Exception {KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);return ks;}
 private SecretKey key(boolean create) throws Exception {
  KeyStore ks=store();if(ks.containsAlias(ALIAS))return (SecretKey)ks.getKey(ALIAS,null);
  if(!create)throw new IllegalStateException("Missing key");
  KeyGenerator gen=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
  gen.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setRandomizedEncryptionRequired(true).build());
  return gen.generateKey();
 }
 private byte[] aad(){return ("ru.konstantinovsk.webtest|"+host+"|v1").getBytes(StandardCharsets.UTF_8);}
 boolean has(){return !host.isEmpty()&&prefs.contains(ENTRY);}
 private JSONObject checked(JSONObject data) throws Exception {
  String uid=data.getString("uid"),refresh=data.getString("refresh");
  if(host.isEmpty()||!uid.matches("(?i)[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}")||refresh.isEmpty()||refresh.length()>8192||refresh.matches(".*\\s.*"))throw new IllegalArgumentException("Invalid session");
  return new JSONObject().put("uid",uid).put("refresh",refresh);
 }
 void save(JSONObject data) throws Exception {
  byte[] plain=checked(data).toString().getBytes(StandardCharsets.UTF_8);
  Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,key(true));cipher.updateAAD(aad());
  String value=Base64.encodeToString(cipher.getIV(),Base64.NO_WRAP)+"."+Base64.encodeToString(cipher.doFinal(plain),Base64.NO_WRAP);
  java.util.Arrays.fill(plain,(byte)0);
  if(!prefs.edit().putString(ENTRY,value).commit())throw new IllegalStateException("Storage error");
 }
 JSONObject load() throws Exception {
  if(!has())return null;
  String[] value=prefs.getString(ENTRY,"").split("\\.",-1);if(value.length!=2)throw new IllegalArgumentException("Invalid vault");
  Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
  cipher.init(Cipher.DECRYPT_MODE,key(false),new GCMParameterSpec(128,Base64.decode(value[0],Base64.NO_WRAP)));cipher.updateAAD(aad());
  byte[] plain=cipher.doFinal(Base64.decode(value[1],Base64.NO_WRAP));
  try{return checked(new JSONObject(new String(plain,StandardCharsets.UTF_8)));}finally{java.util.Arrays.fill(plain,(byte)0);}
 }
 void clear() throws Exception {
  if(!prefs.edit().remove(ENTRY).commit())throw new IllegalStateException("Storage error");
  KeyStore ks=store();if(ks.containsAlias(ALIAS))ks.deleteEntry(ALIAS);
 }
}
