// Standard Unsplash photography, https://unsplash.com/license
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import sharp from 'sharp';
import {mkdirSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const sources=[...new Set('1509062522246-3755977927d7 1523050854058-8df90110c9f1 1503676260728-1c00da094a0b 1532094349884-543bc11b234d 1500530855697-b586d89ba3ee 1524178232363-1fb2b075b655 1507842217343-583bb7270b66 1497633762265-9d179a990aa6 1513258496099-48168024aec0 1516321318423-f06f85e504b3 1518837695005-2083093ee35b 1517486808906-6ca8b3f04846 1523580494863-6f3031224c94 1519389950473-47ba0277781c 1531482615713-2afd69097998 1535982330050-f1c2fb79ff78 1516979187457-637abb4f9353 1544717305-2782549b5136 1513364776144-60967b0f800f 1461896836934-ffe607ba8211 1464822759023-fed622ff2c3b 1523240795612-9a054b0db644 1513475382585-d06e58bcb0e0 1460518451285-97b6aa326961 1481627834876-b7833e8f5570 1512820790803-83ca734da794 1504384308090-c894fdcc538d 1532094349884-543bc11b234d 1511379938547-c1f69419868d 1473448912268-2022ce9509d8 1500534623283-312aade485b7 1502082553048-f009c37129b9 1488521787991-ed7bbaae773c 1503454537195-1dcabb73ffb9 1519452575417-564c1401ecc0 1451187580459-43490279c0fa 1498050108023-c5249f4df085 1500534314209-a25ddb2bd429 1517842645767-c639042777db 1497436072909-f5e4be1713cd'.split(' '))];
const dir=fileURLToPath(new URL('../../web/public/assets/website/',import.meta.url));
mkdirSync(dir,{recursive:true});
const queue=[...sources];
await Promise.all(Array.from({length:5},async()=>{
 while(queue.length){
 const id=queue.shift(),n=sources.indexOf(id),dest=dir+n+'.webp';
 if(existsSync(dest))continue;
 try{
 const {stdout}=await promisify(execFile)('curl.exe',['-fsSL','--max-time','30','https://images.unsplash.com/photo-'+id+'?w='+(n<5?1600:800)+'&q=82'],{encoding:'buffer',maxBuffer:6000000});
 await sharp(stdout).resize({width:n<5?1500:760}).webp({quality:80}).toFile(dest);
 }catch{console.log('Unavailable',n)}
 }
}));
