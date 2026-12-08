// Phosphor 3.0.6 ships TypeScript sources. Its optional NativeWind className
// is not supported by the installed react-native-svg version. This app never uses it.
const fs=require('node:fs');
const path=require('node:path');
const file=path.join(__dirname,'..','node_modules','phosphor-react-native','src','lib','icon-base.tsx');
const source=fs.readFileSync(file,'utf8');
const patched=source.replace(/^[ \t]*className=\{[^\r\n]+\}[ \t]*\r?\n/m,'');
if(patched!==source){fs.writeFileSync(file,patched);console.log('Phosphor: removed unsupported SVG className prop');}
else if(/\bclassName=\{/.test(source)){throw Error('Phosphor SVG compatibility patch needs review');}
