import * as Sentry from '@sentry/react-native';
import {APP_VERSION} from './technicalLogic';
// Manual, explicitly requested test event only; no automatic crash/trace collection.
const dsn=process.env.EXPO_PUBLIC_SENTRY_DSN?.trim()||'';
let initialized=false;
export const diagnosticsConfigured=/^https:\/\/[^\s]+$/.test(dsn);
export async function sendDiagnosticTest(){
 if(!diagnosticsConfigured)throw Error('not-configured');
 if(!initialized){Sentry.init({dsn,enableNative:false,defaultIntegrations:false,sendDefaultPii:false,tracesSampleRate:0,attachStacktrace:false,enableAutoSessionTracking:false,beforeSend:event=>event.message==='KR_MANUAL_DIAGNOSTIC'?{type:event.type,event_id:event.event_id,timestamp:event.timestamp,message:'KR_MANUAL_DIAGNOSTIC',level:'info',release:'konstantinovsk@'+APP_VERSION}:null});initialized=true;}
 Sentry.captureMessage('KR_MANUAL_DIAGNOSTIC','info');
 return Sentry.flush();
}
