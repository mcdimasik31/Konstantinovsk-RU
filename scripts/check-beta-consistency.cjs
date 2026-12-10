const fs=require('node:fs');
const assert=require('node:assert/strict');
const read=p=>fs.readFileSync(p,'utf8');
const packageVersion=JSON.parse(read('package.json')).version;
const lock=JSON.parse(read('package-lock.json'));
assert.equal(JSON.parse(read('app.json')).expo.version,packageVersion,'app.json version mismatch');
assert.equal(lock.version,packageVersion,'package-lock.json version mismatch');
assert.equal(lock.packages[''].version,packageVersion,'lock root version mismatch');
assert.equal(read('src/technicalLogic.ts').match(/APP_VERSION='([^']+)'/)?.[1],packageVersion,'APP_VERSION mismatch');
const migrations=fs.readdirSync('backend').filter(p=>/^\d{3}_.*\.sql$/.test(p)&&!p.endsWith('_cron.sql')).sort();
const inventory=read('backend/check_migrations.sql'),workflow=read('.github/workflows/sql.yml'),health=read('backend/051_remove_city_map.sql');
const ordered=workflow.match(/backend\/\d{3}_[a-z0-9_]+\.sql/g)||[];
assert.deepEqual(ordered,migrations.map(p=>'backend/'+p),'migration order or CI coverage mismatch');
for(const name of migrations){assert.ok(inventory.includes("'"+name+"'"),'inventory missing '+name);assert.ok(health.includes("'"+name+"'"),'readiness missing '+name);}
console.log('Version '+packageVersion+'; '+migrations.length+' ordered migrations; version and migration inventory checks passed.');

require('./check-retired-features.cjs');
