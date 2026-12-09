// Deterministic asset normalization; preserve the original brand mark and source file.
const fs=require('node:fs');
const path=require('node:path');
const {PNG}=require('pngjs');
const dir=path.join(__dirname,'..','assets');
const icon=PNG.sync.read(fs.readFileSync(path.join(dir,'icon.png')));
for(let y=0;y<icon.height;y++)for(let x=0;x<icon.width;x++){
 const nx=x/icon.width,ny=y/icon.height;
 // The mark sits inside the central box. Only constrain the bright outer rim.
 const d=Math.max(0,.15-nx,nx-.85,.25-ny,ny-.78);
 if(d<=0)continue;
 const t=Math.min(1,d/.04),mix=t*t*(3-2*t),i=(y*icon.width+x)*4;
 const peak=Math.max(icon.data[i],icon.data[i+1],icon.data[i+2]);
 if(peak>32){const scale=1-mix*(1-32/peak);for(let c=0;c<3;c++)icon.data[i+c]=Math.round(icon.data[i+c]*scale);}
}
fs.writeFileSync(path.join(dir,'icon-polished.png'),PNG.sync.write(icon));
const blank=new PNG({width:64,height:64});blank.data.fill(0);
fs.writeFileSync(path.join(dir,'splash-transparent.png'),PNG.sync.write(blank));
console.log('Brand assets prepared (original preserved).');
