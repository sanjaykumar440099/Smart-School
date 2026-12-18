import {BadRequestException} from '@nestjs/common';
export type Row=Record<string,string>;
export interface Site {settings:Row; lists:Record<string,Row[]>}
const fonts=['Poppins','Georgia','Arial','Verdana','Trebuchet MS','system-ui'];
const sections='hero welcome about principal vision statistics academics facilities admissions news events notices achievements faculty gallery videos testimonials links history downloads disclosures contact map'.split(' ');
export const catalog=[
 ['classic','Academic Classic','शैक्षिक क्लासिक','classic centered stacked','columns dark light','slider split','grid albums lightbox','#153461','#ca952f','Georgia'],
 ['modern','Modern International','मॉडर्न इंटरनेशनल','transparent minimal','minimal dark','fullscreen video slider','masonry carousel lightbox','#162c39','#c7794e','Georgia'],
 ['kids','Kids Paradise','किड्स पैराडाइज़','playful centered','playful light','illustration slider','albums grid carousel','#653da6','#ff9843','Trebuchet MS'],
 ['digital','Smart Digital School','स्मार्ट डिजिटल स्कूल','digital stacked','dark columns','split video slider','grid carousel lightbox','#3035a4','#22b8bf','Poppins'],
 ['nature','Nature Green Campus','हरित परिसर','nature centered','map columns light','panorama slider','masonry albums grid','#14583d','#dda047','Georgia'],
].map(([id,name,hi,header,footer,banner,gallery,primary,accent,font])=>({id,name,hi,sections,
 options:{header:header.split(' '),footer:footer.split(' '),banner:banner.split(' '),gallery:gallery.split(' '),headingFont:fonts,bodyFont:fonts,button:['square','soft','pill'],language:['en','hi'],position:['header','footer'],layout:id==='kids'?['cards','split']:id==='modern'?['split','cards','wide']:['cards','wide','split'],align:['left','center','right'],effect:['fade','slide'],column:['1','2','3','4']},
 colors:['primary','secondary','accent','background','headerColor','footerColor','footerText'],
 required:{settings:['title'],pages:['title','slug'],menus:['title','position'],banners:['title','image','alt'],sections:['type','title'],media:['album','title'],other:['title']},
 defaults:{primary,secondary:'#167b83',accent,background:'#ffffff',headerColor:'#ffffff',footerColor:primary,footerText:'#ffffff',headingFont:font,bodyFont:'Poppins',button:id==='kids'?'pill':'soft',radius:id==='kids'?'26':'8',language:'en',header:header.split(' ')[0],footer:footer.split(' ')[0],banner:banner.split(' ')[0],gallery:gallery.split(' ')[0],duration:'6',effect:'fade',auto:'1',arrows:'1',dots:'1',pause:'1',login:'1',apply:'1',sticky:'1'}}));
export type Layout=typeof catalog[number];
export function layout(key:string){const item=catalog.find(t=>t.id===key);if(!item)throw new BadRequestException('Unknown template');return item}
export const collections='menus banners sections pages principal history vision academics admissions facilities faculty albums media news events notices achievements testimonials downloads disclosures social statistics links'.split(' ');
export function initial(t:Layout,name:string,branding?:Row):Site{
 const settings:Row={...t.defaults,title:name};
 if(branding)for(const key of ['primary','secondary','accent','background','header'])if(branding[key+'Color'])settings[key==='header'?'headerColor':key]=branding[key+'Color'];
 return {settings,lists:Object.fromEntries(collections.map(k=>[k,[]]))};
}
const localized='title tagline affiliation address announcement about copyright privacy terms description subtitle buttonText alt venue category seoTitle seoDescription heading'.split(' ').flatMap(x=>[x,x+'Hi']);
const common=new Set([...localized,...'image logo favicon mobile cover document url video map phone email'.split(' ')]);
const styleKeys=['header','footer','gallery','banner','layout'];
const settingsKeys=new Set([...common,...Object.keys(catalog[0].defaults),'footerLogo','admissionUrl','footerAbout','footerAboutHi','footerAddress','footerAddressHi','footerEmail','footerPhone','scroll','keywords','columns','footerMap','footerHeading','footerHeadingHi']);
const itemKeys=new Set([...common,...'id active public parent position column blank page slug album align overlay opacity textColor background start end time endTime featured pinned priority type layout value bannerImage images'.split(' ')]);
const assetKeys=new Set('image logo favicon mobile cover document footerLogo bannerImage'.split(' '));
const reject=(msg:string):never=>{throw new BadRequestException(msg)};
export function assets(site:Site){
 const result=new Set<string>();
 for(const row of [site.settings,...Object.values(site.lists).flat()])for(const [k,v] of Object.entries(row)){
 if(v&&assetKeys.has(k))result.add(v);
 if(k==='images'&&v)v.split(',').forEach(x=>result.add(x));
 }
 return [...result];
}
export function validate(site:Site,t:Layout){
 if(!site||!site.settings||!site.lists||Object.keys(site).some(k=>!['settings','lists'].includes(k))||Object.keys(site.lists).some(k=>!collections.includes(k)))reject('Invalid site');
 const ids=new Set<string>(),slugs=new Set<string>();
 for(const group of ['settings',...collections]){
 const rows=group==='settings'?[site.settings]:site.lists[group];
 if(!Array.isArray(rows)||rows.length>500)reject('Invalid '+group);
 for(const r of rows){
 if(!r||typeof r!=='object'||Array.isArray(r))reject(group);
 for(const [k,v] of Object.entries(r)){
 if(!(group==='settings'?settingsKeys:itemKeys).has(k)||typeof v!=='string'||v.length>(k.startsWith('description')?40000:1500))reject('Invalid '+k);
 if(!v)continue;
 if(['url','admissionUrl'].includes(k)&&!(/^(https?:\/\/[^\s\\]+|#[\w-]+|\/(?!\/)[\w/-]*)$/i.test(v)))reject('Invalid link');
 if(k==='video'&&!/^https:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/|vimeo\.com\/)[\w-]+$/.test(v))reject('Use a YouTube or Vimeo link');
 if(['map','footerMap'].includes(k)&&!/^https:\/\/www\.google\.com\/maps\/embed\?[^\s]+$/.test(v))reject('Use Google Maps embed URL');
 if([...t.colors,'overlay','textColor'].includes(k)&&!/^#[\da-f]{6}$/i.test(v))reject('Invalid colour');
 if(Object.hasOwn(t.options,k)&&!styleKeys.includes(k)&&!(t.options as Record<string,string[]>)[k].includes(v))reject('Invalid '+k);
 if(['radius','duration','opacity','columns'].includes(k)&&(!/^\d+$/.test(v)||+v>100))reject(k);
 if(['start','end'].includes(k)&&(!/^\d{4}-\d{2}-\d{2}$/.test(v)||isNaN(Date.parse(v))))reject('Invalid date');
 if(['time','endTime'].includes(k)&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(v))reject('Invalid time');
 }
 const required=(t.required as Record<string,string[]>)[group]??t.required.other;
 for(const key of required)if(!r[key]?.trim())reject(group+' requires '+key);
 if(group==='settings')continue;
 if(!/^[a-zA-Z0-9-]{1,80}$/.test(r.id||'')||ids.has(r.id))reject('Duplicate item');
 ids.add(r.id);
 if(r.end&&r.start>r.end)reject('Invalid date range');
 if(group==='sections'&&!sections.includes(r.type))reject('Unsupported section');
 if(group==='pages'){if(!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(r.slug)||slugs.has(r.slug))reject('Invalid or duplicate page slug');slugs.add(r.slug)}
 if(group==='media'&&(!site.lists.albums.some(x=>x.id===r.album)||(!r.image&&!r.video)))reject('Album and media required');
 if(group==='menus'){
 if(!r.page&&!r.url&&!r.document&&!rows.some(x=>x.parent===r.id))reject('Add a menu destination');
 if(r.page&&!site.lists.pages.some(x=>x.id===r.page))reject('Missing page');
 }
 if(['menus','pages'].includes(group)){
 let next=r.parent;const seen=new Set([r.id]);
 while(next){const parent=rows.find(x=>x.id===next);if(!parent||seen.has(next)||parent.position!==r.position)throw new BadRequestException('Invalid parent');seen.add(next);next=parent.parent;}
 }
 }}
 if(assets(site).some(v=>!/^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.test(v)))reject('Invalid media');
}
export function renderable(input:Site,t:Layout){
 const site=structuredClone(input),lists=site.lists;
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
 for(const k of collections)lists[k]=lists[k].filter(r=>r.active==='1'&&r.public==='1'&&(!['notices','banners'].includes(k)||((!r.start||r.start<=today)&&(!r.end||r.end>=today))));
 for(const k of ['pages','menus']){
 if(k==='menus')lists[k]=lists[k].filter(x=>!x.page||lists.pages.some(p=>p.id===x.page));
 while(lists[k].some(x=>x.parent&&!lists[k].some(p=>p.id===x.parent)))lists[k]=lists[k].filter(x=>!x.parent||lists[k].some(p=>p.id===x.parent));
 }
 lists.media=lists.media.filter(x=>lists.albums.some(a=>a.id===x.album));
 for(const key of styleKeys.slice(0,4))if(!(t.options as Record<string,string[]>)[key].includes(site.settings[key]))site.settings[key]=(t.defaults as Row)[key];
 if(site.settings.banner!=='video')for(const b of lists.banners)delete b.video;
 for(const s of lists.sections)if(!t.options.layout.includes(s.layout))s.layout=t.options.layout[0];
 return site;
}
