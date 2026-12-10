const fs=require('node:fs');const assert=require('node:assert/strict');const path=require('node:path');
const retired=['MusicPro','musicStorage','musicLogic','audioFocus','UrbanMap','StoriesPro','storyPlaybackLogic'];
for(const name of retired)assert.ok(!fs.existsSync('src/'+name+'.tsx')&&!fs.existsSync('src/'+name+'.ts'),'retired module '+name);
const config=JSON.parse(fs.readFileSync('app.json','utf8')).expo;
const deps=JSON.parse(fs.readFileSync('package.json','utf8')).dependencies;
for(const n of ['expo-location','react-native-maps'])assert.ok(!(n in deps),'retired native dependency '+n);
assert.equal(config.plugins.find(x=>Array.isArray(x)&&x[0]==='expo-audio')[1].enableBackgroundPlayback,false);
for(const p of ['android.permission.ACCESS_FINE_LOCATION','android.permission.ACCESS_COARSE_LOCATION'])assert.ok(config.android.blockedPermissions.includes(p));
for(const file of ['App.tsx',...fs.readdirSync('src').filter(n=>/\.tsx?$/.test(n)).map(n=>path.join('src',n))]){
 const src=fs.readFileSync(file,'utf8');
 assert.ok(!/from ['"](?:expo-location|react-native-maps|\.\/UrbanMap|\.\/MusicPro|\.\/musicStorage|\.\/musicLogic|\.\/audioFocus)['"]/.test(src),'retired import: '+file);
}
console.log('Removed feature checks passed; expo-audio remains for voice messages.');

assert.ok(!/\bStoriesPro\b/.test(fs.readFileSync('App.tsx','utf8')),'Stories must not be mounted on home');
assert.ok(!/\bStoriesPro\b/.test(fs.readFileSync('src/CommunitiesPro.tsx','utf8')),'Stories must not be mounted in communities');

for(const file of ['App.tsx',...fs.readdirSync('src').filter(n=>/\.tsx?$/.test(n)).map(n=>path.join('src',n))])assert.ok(!/\bkr_story_|\bStoriesPro\b|\bstoryPlaybackLogic\b/.test(fs.readFileSync(file,'utf8')),'retired story code: '+file);
