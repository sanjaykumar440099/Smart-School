import { DEFER_PRIVATE_IMAGES, SiteImage } from '../../../../../web/src/app/features/public-website/shared/site-image';
import { confirmAction } from '../../../../../web/src/app/core/feedback/admin-alerts';
import {Component,inject,signal,computed} from '@angular/core';
import {DatePipe,NgTemplateOutlet} from '@angular/common';
import {FormControl,FormRecord,FormsModule,ReactiveFormsModule,ValidatorFn,Validators} from '@angular/forms';
import {ActivatedRoute,RouterLink} from '@angular/router';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {LanguageService} from '../../core/i18n/language.service';
import {TenantBrandingService} from '../../core/tenant/tenant-branding.service';
import {WebsiteService} from './services/website.service';
import {tools,labels,fields,uploads,switches,bilingual,Workspace,Lead} from './models/editor';
import {WebsiteView} from '../../../../../web/src/app/features/public-website/shared/site';
import {Content,Row,Block} from '../../../../../web/src/app/features/public-website/models/site';

@Component({selector:'website-editor',imports:[NgTemplateOutlet,RouterLink,DatePipe,FormsModule,ReactiveFormsModule,WebsiteView,SiteImage],providers:[WebsiteService,{provide:DEFER_PRIVATE_IMAGES,useValue:true}],templateUrl:'./editor.html',styleUrl:'./editor.scss'})
export class WebsiteEditor{
 readonly formats=[['H2','## ',''],['B','**','**'],['I','*','*'],['•','- ',''],['▦','\n| A | B\n| 1 | 2\n',''],['↗','[','](https://)']];
 private pendingTool='';
 quick(k:string){if(['banners','pages','events','media'].includes(k))this.pendingTool=k}
 showSlider(){this.tool.set('slider');this.bind('')}
 showBanners(){this.tool.set('banners');this.bind('')}
 readonly service=inject(WebsiteService);
 readonly brand=inject(TenantBrandingService);
 readonly lang=inject(LanguageService);
 readonly state=signal<Workspace|null>(null);
 readonly content=signal<Content>({settings:{},lists:{}});
 readonly tool=signal('dashboard');readonly selected=signal('');
 readonly dirty=signal(false);readonly busy=signal(false);readonly notice=signal('');readonly failed=signal(false);
 readonly inbox=signal<Lead[]>([]);
 readonly search=signal('');readonly filter=signal('');
 readonly leads=computed(()=>this.inbox().filter(l=>l.kind===(this.tool()==='admission'?'admission':'contact')&&(!this.filter()||l.status===this.filter())&&[l.name,l.phone,l.email,l.message].join(' ').toLowerCase().includes(this.search().toLowerCase())));
 readonly statuses=['NEW','CONTACTED','FOLLOW_UP','CONVERTED','CLOSED'];
 readonly singles=['appearance','header','footer','contact','seo','slider'];
 readonly thumbnail = computed(() => {
   const { settings, lists } = this.content();
   const banner = lists['banners']?.find(b => b['active'] === '1' && b['public'] === '1' && b['image']);
   return banner?.['image'] || settings['bannerImage'] || settings['cover'] || settings['logo'] || '';
 });
 readonly metrics=['pages','banners','media','events','notices','admission','enquiries'];
 readonly shortcuts=['appearance','banners','pages','events','media','preview','publish'];
 readonly groups=tools;readonly fields=fields;readonly uploads=uploads;readonly switches=switches;
 readonly form=new FormRecord<FormControl<string>>({});
 readonly rows=computed(()=>this.content().lists[this.tool()]??[]);
 readonly single=computed(()=>this.singles.includes(this.tool()));
 readonly item=computed(()=>this.single()?this.content().settings:this.rows().find(r=>r['id']===this.selected()));
 readonly instances=computed(()=>{
 const visit=(n:Block):Block[]=>[n,...(n.columns?.flatMap(c=>c.flatMap(visit))??[])];
 return this.state()?.draftDesign?.pages.flatMap(p=>p.blocks.flatMap(visit)).filter(n=>n.key!=='row')||[]
 });
 readonly restrictions=computed(()=>{
 const w=this.state(),k=this.tool();if(!w?.draftDesign)return [];
 const visit=(n:Block):Block[]=>[n,...(n.columns?.flatMap(c=>c.flatMap(visit))??[])];
 return w.draftDesign.pages.flatMap(p=>p.blocks.flatMap(visit)).filter(n=>{
 const c=w.components.find(x=>x.key===n.key);return c&&(c.source===k||c.category===k||(k==='slider'&&c.category==='banner')||(k==='appearance'&&['header','footer'].includes(c.category)))})
 });
 readonly restricted=computed(()=>this.restrictions().some(n=>n.locked||n.editable.length<4));
 allowed(field:string){
 const key=field.replace(/Hi$/,'');
 const group=['image','mobile','video','images','cover','logo'].includes(key)?'image':['document','url','page'].includes(key)?'url':key==='title'?'title':'description';
 return this.restrictions().every(n=>!n.locked&&n.editable.includes(group))
 }
 readonly keys=computed(()=>{
 const k=this.tool();if(!fields[k])return [];
 const keys=fields[k].split(' ').filter(x=>(x!=='instance'||this.instances().length>0)&&!(k==='banners'&&x==='video'&&!this.state()?.draftDesign&&this.content().settings['banner']!=='video')&&!(x==='column'&&this.item()?.['position']!=='footer'));
 return [...keys.flatMap(x=>bilingual.includes(x)?[x,x+'Hi']:[x]),...(this.single()?[]:['active','public'])].filter(f=>this.allowed(f));
 });
 readonly mediaQuery=signal('');
 readonly matches=computed(()=>{const content=this.content();const q=this.mediaQuery().trim().toLowerCase();const rows=Object.values(content.lists).flat();return this.service.index().map(a=>{const refs=rows.filter(row=>Object.values(row).some(v=>v.includes(a.id)));return {...a,uses:refs.length+Number(Object.values(content.settings).includes(a.id)),name:refs.map(r=>this.name(r)).join(', ')||a.id.slice(0,8)}}).filter(a=>a.mime.startsWith('image/')&&(a.name+a.id).toLowerCase().includes(q))});
 gallery(open:boolean){if(open)void this.run(()=>this.service.loadCatalog())}
 readonly previewWidth=signal(1200);
 readonly previewPage=signal('');
 drag=-1;crop=signal<{file:File;url:string;k:string}|null>(null);ratio='16:9';zoom=1;cropX=50;cropY=50;
 constructor(){
 inject(ActivatedRoute).paramMap.pipe(takeUntilDestroyed()).subscribe(params=>{
 this.tool.set(params.get('tool')||'dashboard');this.search.set('');this.filter.set('');this.selected.set('');this.previewPage.set('');this.bind();if(this.pendingTool===this.tool()){this.pendingTool='';this.add()}
 if(this.state()?.available) void this.loadTool();
 });
 this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(()=>{const r=this.item();if(!r)return;
 for(const [k,v] of Object.entries(this.form.getRawValue()))if(r[k]!==v&&(v||k in r))r[k]=v;
 this.touch();
 });
 void this.run(async()=>{this.apply(await this.service.load());if(this.state()?.available) await this.loadTool();});
 }
 tr(en:string,hi:string){return this.lang.currentLanguage()==='hi'?hi:en}
 title(k:string){const v=tools.find(a=>a[0]===k);return v?this.tr(v[1],v[2]):this.tr(k==='slider'?'Slider settings':k,k==='slider'?'स्लाइडर सेटिंग':k)}
 label(k:string){const x=labels[k.replace(/Hi$/,'')];return (x?this.tr(x[0],x[1]):k)+(k.endsWith('Hi')?' · हिन्दी':'')}
 name(r:Row){return this.tr(r['title'],r['titleHi']||r['title'])||this.tr('Untitled','बिना नाम')}
 status(k:string){return this.tr(k.replace('_',' '),['नया','संपर्क किया','अनुवर्ती','परिवर्तित','बंद'][this.statuses.indexOf(k)])}
 publicUrl(){return location.protocol+'//'+this.state()?.hostname+(location.port?':'+location.port:'')+'/'}
 total(k:string){return k==='admission'||k==='enquiries'?this.state()?.counts[k==='admission'?'admission':'contact']||0:this.content().lists[k].filter(x=>k!=='media'||x['image']).length}
 private async loadTool() {
   const tool=this.tool();
   if(tool==='dashboard') {
     // Counts come with the workspace. A thumbnail must not block the dashboard.
     void this.service.previewAsset(this.thumbnail()).catch(()=>undefined);
     return;
   }
   try {
     if(['admission','enquiries'].includes(tool)) await this.refreshInbox();
   } catch {
     if(this.tool()===tool) {
       this.failed.set(true);
       this.notice.set(this.tr('Unable to load this section. Please retry.', 'यह अनुभाग लोड नहीं हुआ। फिर प्रयास करें।'));
     }
   }
 }
 openPreview(dialog:HTMLDialogElement) {
   dialog.showModal();
 }
 async refreshInbox(){this.inbox.set((await this.service.inbox()).map(l=>({...l,followUp:l.followUp?.slice(0,10)||''})))}
 apply(w:Workspace){this.state.set(w);if(!w.available)return;this.content.set(w.draft);this.dirty.set(false);this.bind()}
 bind(id=this.selected()){
 this.selected.set(id);
 for(const k of Object.keys(this.form.controls))this.form.removeControl(k,{emitEvent:false});
 if(!this.state()?.available)return;
 const r=this.item();if(!r)return;
 for (const field of uploads) {
   for (const id of (r[field] || '').split(',').filter(Boolean)) {
     void this.service.previewAsset(id).catch(()=>undefined);
   }
 }
 for(const k of this.keys().concat(this.tool()==='menus'?['column']:[])){
 let value=r[k]??'';
 const opts=this.state()?.schema.options[k];
 if(opts&&!opts.includes(value))value=opts[0];
 const validators:ValidatorFn[]=[];
 if(this.isRequiredField(k))validators.push(Validators.required);
 if(this.isPhoneField(k))validators.push(Validators.pattern(/^(?:\+91[\s-]?)?[0-9]{5}[\s-]?[0-9]{5}$/));
 if(this.isEmailField(k))validators.push(Validators.pattern(/^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/));
 this.form.addControl(k,new FormControl(value,{nonNullable:true,validators}),{emitEvent:false});
 }
 }
 touch(){const group=this.tool(),item=this.item();
 this.content.update(d=>{
 const lists={...d.lists};
 if(group==='menus')lists[group]=lists[group].map(row=>row===item?{...row}:row);
 return {...d,lists};
 });this.dirty.set(true);this.notice.set('')}
 addResults(){
 this.add();
 this.form.patchValue({title:'Results',titleHi:'परीक्षा परिणाम',position:'header',url:'/results',active:'1',public:'1'});
 }
 add(){
 const k=this.tool(),id=crypto.randomUUID();
 const r:Row={id,title:'',active:'1',public:'0'};
 if(k==='menus')Object.assign(r,{position:'header',column:'1'});
 if(k==='sections')Object.assign(r,{type:'welcome',layout:this.state()?.schema.options['layout'][0]});
 if(k==='banners')Object.assign(r,{align:'left',overlay:'#081829',opacity:'40',textColor:'#ffffff'});
 if(k==='media')r['album']=this.content().lists['albums'][0]?.['id']||'';
 this.content().lists[k]=[r,...this.rows()];this.touch();this.bind(id);
 }
 move(from:number,to:number){
 if(from<0||to<0||to>=this.rows().length||from>=this.rows().length)return;
 const rows=[...this.rows()];rows.splice(to,0,rows.splice(from,1)[0]);this.content().lists[this.tool()]=rows;this.touch();this.drag=-1;
 }
 async remove(i:number){if(!(await confirmAction(this.tr('Remove this item from the draft?','ड्राफ़्ट से हटाएँ?'),this.tr('Remove','हटाएँ'))))return;
 const id=this.rows()[i]['id'];this.content().lists[this.tool()]=this.rows().filter(x=>x['id']!==id);this.touch();if(this.selected()===id)this.bind('')}

 options(k:string):{value:string;label:string}[]|null{
 if(k==='instance')return [{value:'',label:this.tr('Automatic','स्वचालित')},...this.instances().map(n=>({value:n.id,label:n.key+' · '+n.id.slice(0,6)}))];
 if(['parent','page','album'].includes(k))return (this.content().lists[k==='album'?'albums':k==='page'?'pages':this.tool()]||[]).filter(r=>r!==this.item()&&(k!=='parent'||r['position']===this.item()?.['position'])).map(r=>({value:r['id'],label:this.name(r)}));
 const t=this.state()!.schema;
 return (k==='type'?t.sections:t.options[k])?.map(value=>({value,label:this.option(value)}))??null
 }
 option(v:string){
 const hi:Record<string,string>={hero:'बैनर',welcome:'स्वागत',about:'परिचय',map:'मानचित्र',videos:'वीडियो',split:'विभाजित',square:'चौकोर',soft:'गोल कोने',pill:'गोल',en:'अंग्रेज़ी',hi:'हिन्दी',header:'हेडर',footer:'फुटर',cards:'कार्ड',wide:'चौड़ा',left:'बाएँ',right:'दाएँ',center:'मध्य',fade:'फीका',slide:'स्लाइड'};
 return this.tr(v[0].toUpperCase()+v.slice(1),hi[v]||this.title(v))
 }
 isPhoneField(k:string){return ['phone','footerPhone'].includes(k)}
 isEmailField(k:string){return ['email','footerEmail'].includes(k)}
 isRequiredField(k:string){const w=this.state();const group=this.single()?'settings':this.tool();return !!(w&&(w.schema.required[group]||w.schema.required['other'])?.includes(k))}
 fieldInvalid(k:string){const c=this.form.controls[k];return !!c&&c.invalid&&(c.touched||c.dirty||!!c.value)}
 onPhoneInput(k:string,event:Event){
 if(!this.isPhoneField(k))return;
 const input=event.target as HTMLInputElement;
 const leadingPlus=input.value.startsWith('+')?'+':'';
 const cleaned=(leadingPlus+input.value.slice(leadingPlus.length).replace(/[^0-9\s-]/g,'')).slice(0,16);
 if(input.value!==cleaned){input.value=cleaned;this.form.controls[k]?.setValue(cleaned)}
 }
 inputType(k:string){return this.state()?.schema.colors.includes(k)||['textColor','overlay'].includes(k)?'color':this.isPhoneField(k)?'tel':this.isEmailField(k)?'email':['start','end'].includes(k)?'date':['time','endTime'].includes(k)?'time':['priority','opacity','duration','columns','radius'].includes(k)?'number':'text'}
 async run(fn:()=>Promise<void>){
 if(this.busy())return;this.busy.set(true);this.failed.set(false);this.notice.set('');
 try{await fn()}catch(e:unknown){this.failed.set(true);const error=e as {status?:number;error?:{message?:string}};
 this.notice.set(error.status===409?this.tr('A newer revision exists. Reload before saving.','नया संस्करण मिला। फिर लोड करें।'):this.tr(error.error?.message||'Unable to complete request.','अनुरोध पूरा नहीं हुआ। आवश्यक फ़ील्ड, लिंक और तिथियाँ जाँचें।'))}
 finally{this.busy.set(false)}
 }
 async save(publish=false){
 if(this.form.invalid){this.form.markAllAsTouched();this.failed.set(true);this.notice.set(this.tr('Please fix the invalid fields before saving.','सहेजने से पहले अमान्य फ़ील्ड सुधारें।'));return}
 if(publish&&!(await confirmAction(this.tr('Publish this draft for all visitors?','वेबसाइट प्रकाशित करें?'),this.tr('Publish','प्रकाशित करें'))))return;
 await this.run(async()=>{
 if(this.dirty())this.apply(await this.service.save(this.content(),this.state()!.revision));
 if(publish)this.apply(await this.service.action('publish',this.state()!.revision));
 this.notice.set(publish?this.tr('Website published','वेबसाइट प्रकाशित हुई'):this.tr('Draft saved','ड्राफ़्ट सहेजा गया'));
 })
 }
 async restore(id:string){if(await confirmAction(this.tr('Replace your draft with this version?','इस संस्करण से ड्राफ़्ट बदलें?'),this.tr('Restore','पुनर्स्थापित करें')))void this.run(async()=>{this.apply(await this.service.action('restore/'+id,this.state()!.revision));await this.loadTool();this.notice.set(this.tr('Draft restored','ड्राफ़्ट पुनर्स्थापित'))})}
 update(l:Lead){void this.run(async()=>{await this.service.update(l);await this.refreshInbox();this.notice.set(this.tr('Updated','अपडेट हुआ'))})}
 export(){
 const cell=(s:string)=>'<Cell><Data ss:Type="String">'+String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')+'</Data></Cell>';
 const rows=[['Name','Phone','Email','Message','Status','Follow up','Remarks'],...this.leads().map(l=>[l.name,l.phone,l.email,l.message,l.status,l.followUp,l.remarks])];
 const data='<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Enquiries"><Table>'+rows.map(r=>'<Row>'+r.map(cell).join('')+'</Row>').join('')+'</Table></Worksheet></Workbook>';
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'application/vnd.ms-excel'}));a.download='enquiries.xml';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
 }
 format(area:HTMLTextAreaElement,open:string,close=''){
 const start=area.selectionStart,end=area.selectionEnd;
 area.setRangeText(open+area.value.slice(start,end)+close,start,end,'end');area.dispatchEvent(new Event('input'));area.focus()
 }
 async pick(k:string,el:HTMLInputElement){
 const files=Array.from(el.files||[]);el.value='';if(!files.length)return;
 if(files.length===1&&k!=='document'&&k!=='images'){this.zoom=1;this.cropX=this.cropY=50;this.ratio='original';this.crop.set({file:files[0],url:URL.createObjectURL(files[0]),k});return}
 await this.send(k,files)
 }
 cancelCrop(){if(this.crop())URL.revokeObjectURL(this.crop()!.url);this.crop.set(null)}
 async cropImage(img:HTMLImageElement){
 const c=this.crop()!;if(this.ratio==='original'){this.cancelCrop();return this.send(c.k,[c.file])}
 const ratio=this.ratio==='16:9'?16/9:this.ratio==='4:5'?.8:1;
 const w=Math.min(img.naturalWidth,img.naturalHeight*ratio)/this.zoom,h=w/ratio;
 const canvas=document.createElement('canvas');canvas.width=Math.min(1920,w);canvas.height=canvas.width/ratio;
 canvas.getContext('2d')!.drawImage(img,(img.naturalWidth-w)*this.cropX/100,(img.naturalHeight-h)*this.cropY/100,w,h,0,0,canvas.width,canvas.height);
 const file=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/webp',.9));if(file){this.cancelCrop();await this.send(c.k,[file])}
 }
 async send(k:string,files:Blob[]){
 await this.run(async()=>{
 const album=this.item()?.['album'];
 const ids:string[]=[];
 for(const [i,file] of files.entries()){
 const id=await this.service.upload(file);ids.push(id);
 if(k==='images')continue;
 if(i){this.add();if(album)this.form.controls['album'].setValue(album)}
 this.form.controls[k].setValue(id);
 if(k==='image'&&!this.item()?.['title']&&file instanceof File){const name=file.name.replace(/\.[^.]+$/,'');this.form.controls['title']?.setValue(name);this.form.controls['alt']?.setValue(name)}
 }
 if(k==='images')this.form.controls[k].setValue(ids.join(','))
 })
 }
}
