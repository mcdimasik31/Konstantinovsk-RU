package ru.konstantinovsk.webtest;
import android.app.Activity;
import android.os.Bundle;
import android.net.Uri;
import android.view.View;
import android.webkit.*;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;
import java.util.Map;

public final class MainActivity extends Activity {
 private static final String HOST="appassets.androidplatform.net";
 private static final String HOME="https://"+HOST+"/assets/index.html";
 private WebView web;
 private NativeBridge bridge;
 private static final Map<String,String> MIME=new java.util.HashMap<>();
 static { MIME.put("index.html","text/html"); MIME.put("style.css","text/css"); MIME.put("app.mjs","text/javascript"); MIME.put("model.mjs","text/javascript"); MIME.put("ui.mjs","text/javascript"); MIME.put("backend.mjs","text/javascript"); MIME.put("cache.mjs","text/javascript"); MIME.put("server-ui.mjs","text/javascript"); MIME.put("server-config.mjs","text/javascript"); MIME.put("social.mjs","text/javascript"); MIME.put("messenger.mjs","text/javascript"); MIME.put("messenger-ui.mjs","text/javascript"); MIME.put("city.mjs","text/javascript"); MIME.put("city-ui.mjs","text/javascript"); MIME.put("native.mjs","text/javascript"); MIME.put("native-ui.mjs","text/javascript"); MIME.put("performance.mjs","text/javascript"); MIME.put("publication-media.mjs","text/javascript"); MIME.put("chat-attachment.mjs","text/javascript"); MIME.put("realtime.mjs","text/javascript"); }
 private static boolean local(Uri u){return "https".equals(u.getScheme())&&HOST.equals(u.getHost())&&u.getPort()==-1&&u.getUserInfo()==null&&u.getQuery()==null;}
 private static boolean allowedNetwork(Uri u,WebResourceRequest r){String host=BuildConfig.WEB_LAB_HOST;String path=u.getPath();String method=r.getMethod();return !host.isEmpty()&&"https".equals(u.getScheme())&&host.equals(u.getHost())&&u.getPort()==-1&&u.getUserInfo()==null&&!r.isForMainFrame()&&path!=null&&("GET".equals(method)||"POST".equals(method)||"OPTIONS".equals(method))&&(path.startsWith("/auth/v1/")||path.startsWith("/rest/v1/")||path.startsWith("/storage/v1/object/sign/")||(("POST".equals(method)||"OPTIONS".equals(method))&&path.matches("/storage/v1/object/(kr-post-media|kr-community-post-media|kr-chat-media)/[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}/((image|gallery-[1-4]|photo-[1-5])\\.jpg|video\\.mp4|voice\\.m4a)")));}
 private WebResourceResponse denied(){return new WebResourceResponse("text/plain","UTF-8",403,"Forbidden",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));}
 @Override public void onCreate(Bundle b){
  super.onCreate(b);
  getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
  FrameLayout root=new FrameLayout(this);
  root.setBackgroundColor(0xff09090b);
  web=new WebView(this);
  root.addView(web,new FrameLayout.LayoutParams(-1,-1));
  root.setOnApplyWindowInsetsListener((v,i)->{v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());return i;});
  setContentView(root);root.requestApplyInsets();
  getWindow().setStatusBarColor(0xff09090b);getWindow().setNavigationBarColor(0xff09090b);
  WebSettings s=web.getSettings();
  s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
  s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);
  s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setJavaScriptCanOpenWindowsAutomatically(false);s.setSupportMultipleWindows(false);
  WebView.setWebContentsDebuggingEnabled(false);
  web.setWebChromeClient(new WebChromeClient());
  web.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){Uri u=r.getUrl();return !local(u)||!"/assets/index.html".equals(u.getPath());}
   @Override public boolean shouldOverrideUrlLoading(WebView v,String url){Uri u=Uri.parse(url);return !local(u)||!"/assets/index.html".equals(u.getPath());}
   @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
    Uri u=r.getUrl();String path=u.getPath();
    if(allowedNetwork(u,r))return null;
    if(!local(u)||!"GET".equals(r.getMethod())||path==null||!path.startsWith("/assets/"))return denied();
    String file=path.substring(8);String mime=MIME.get(file);
    if(mime==null)return denied();
    try{return new WebResourceResponse(mime,"UTF-8",getAssets().open(file));}catch(IOException e){return denied();}
   }
  });
  bridge=new NativeBridge(this,web);
  if(b==null||web.restoreState(b)==null)web.loadUrl(HOME);
 }
 @Override protected void onSaveInstanceState(Bundle out){web.saveState(out);super.onSaveInstanceState(out);}
 @Override public void onBackPressed(){if(web.canGoBack())web.goBack();else super.onBackPressed();}
 @Override protected void onActivityResult(int requestCode,int resultCode,android.content.Intent data){super.onActivityResult(requestCode,resultCode,data);if(bridge!=null)bridge.activityResult(requestCode,resultCode,data);}
 @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){super.onRequestPermissionsResult(code,permissions,results);if(bridge!=null)bridge.permissionResult(code);}
 @Override protected void onStop(){if(bridge!=null)bridge.background();super.onStop();}
 @Override protected void onDestroy(){if(bridge!=null)bridge.close();web.destroy();super.onDestroy();}
}
