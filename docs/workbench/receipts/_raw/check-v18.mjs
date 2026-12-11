const fs=require('fs'); const {execSync}=require('child_process');
const pkg=JSON.parse(fs.readFileSync('dsh-ide-plugin/package.json','utf8'));
const globs=pkg.files||[];
const tgz='dsh-ide-plugin/dist/dsh-ide-0.2.3-alpha.5.tgz';
const fileEntries=execSync('tar -tzf '+tgz,{encoding:'utf8'}).trim().split(/\r?\n/)
  .filter(e=>!e.endsWith('/') && e!=='package').map(e=>e.replace(/^package\//,''));
function matches(rel){
  if(rel==='package.json') return {ok:true, via:'npm-always'};
  for(const g of globs){
    if(g.endsWith('/**')){
      const prefix=g.slice(0,-3);
      if(rel===prefix || rel.startsWith(prefix+'/')) return {ok:true, via:g};
    } else if(rel===g) return {ok:true, via:g};
  }
  return {ok:false};
}
const extras=[];
for(const f of fileEntries){
  const m=matches(f);
  if(!m.ok) extras.push(f);
}
console.log('extras:', extras.length?extras.join(', '):'(none)');
console.log('file_count:', fileEntries.length);
