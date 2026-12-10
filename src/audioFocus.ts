// In-app audio arbitration. Recording blocks music; voice/video requests stop music without auto-resume.
const listeners=new Set<()=>void>(),holds=new Set<symbol>();
export function pauseMusic(){for(const fn of [...listeners]){try{fn();}catch{/* A released native player must not block other listeners. */}}}
export function musicBlocked(){return holds.size>0;}
export function subscribeMusicPause(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn);};}
export function holdMusic(){const token=Symbol();holds.add(token);pauseMusic();let released=false;return ()=>{if(!released){released=true;holds.delete(token);}};}
