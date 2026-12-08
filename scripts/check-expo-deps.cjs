// Prevent native peer dependencies from drifting to a newer Expo SDK.
const {execFileSync}=require('node:child_process');
const tree=JSON.parse(execFileSync(process.platform==='win32'?'npm.cmd':'npm',['ls','--all','--json','expo','expo-audio','expo-asset','expo-constants'],{encoding:'utf8'}));
const names=['expo','expo-audio','expo-asset','expo-constants'];
const versions=Object.fromEntries(names.map(n=>[n,new Set()]));
function visit(node){for(const [name,dep] of Object.entries(node.dependencies||{})){if(versions[name]&&dep.version)versions[name].add(dep.version);visit(dep);}}
visit(tree);
for(const name of names){const v=[...versions[name]];console.log(name+': '+v.join(', '));if(v.length!==1||!v[0].startsWith('55.'))throw Error('Несовместимая или дублированная зависимость: '+name);}
console.log('Expo SDK 55: аудио и зависимости согласованы.');
