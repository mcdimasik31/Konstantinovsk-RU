// react-native-webrtc 124.0.7 declares the dynamic Maven coordinate 124.+.
// Pin to the published stable M124 artifact to avoid querying snapshot metadata.
const fs=require('node:fs');
const path=require('node:path');
const file=path.join(__dirname,'..','node_modules','react-native-webrtc','android','build.gradle');
const source=fs.readFileSync(file,'utf8');
const dynamic='org.jitsi:webrtc:124.+';
const pinned='org.jitsi:webrtc:124.0.0';
if(source.includes(dynamic)){
 const patched=source.replaceAll(dynamic,pinned);
 fs.writeFileSync(file,patched);
 console.log('WebRTC: pinned Android Maven dependency to 124.0.0');
}else if(!source.includes(pinned)){
 throw Error('WebRTC Android dependency changed; review the compatibility patch');
}
