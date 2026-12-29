import { SiteImage } from './site-image';
import {ResultsService} from '../results/services/results.service';
import type {Options} from '../results/models/results';
import {ResultVerification} from '../results/result-verification/result-verification';
import {StudentResultChecker} from '../../../website-components/student-result-checker/student-result-checker.component';
import {LayoutTree} from './layout-tree';
import {Component,inject,input,output,signal,computed,effect,HostListener} from '@angular/core';
import {NgTemplateOutlet,NgStyle} from '@angular/common';
import {FormBuilder,ReactiveFormsModule,Validators} from '@angular/forms';
import {HttpClient} from '@angular/common/http';
import {DomSanitizer} from '@angular/platform-browser';
import {Meta,Title} from '@angular/platform-browser';
import {firstValueFrom} from 'rxjs';
import {Row,Content,rich,Design,Block} from '../models/site';

@Component({selector:'school-website',providers:[ResultsService],imports: [SiteImage, StudentResultChecker,ResultVerification,LayoutTree,NgTemplateOutlet,NgStyle,ReactiveFormsModule],templateUrl:'./site.html',styleUrl:'./site.scss'})
export class WebsiteView{
 readonly resultOptions=signal<Options|null>(null);
 readonly resultService=inject(ResultsService);
 readonly special=computed(()=>['results','verify-result'].includes(this.slug()));
 readonly activePath=location.pathname;
 expanded=signal<string[]>([]);
 openMenu(id:string,show:boolean){this.expanded.update(ids=>show?[...new Set([...ids,id])]:ids.filter(x=>x!==id))}
 hoverMenu(id:string,show:boolean){if(!this.mobile()&&matchMedia('(hover:hover)').matches)this.openMenu(id,show)}
 leaveMenu(event:FocusEvent,id:string){if(event.currentTarget instanceof HTMLElement&&(!(event.relatedTarget instanceof Node)||!event.currentTarget.contains(event.relatedTarget)))this.openMenu(id,false)}
 readonly premium=computed(()=>this.design()?.category==='Premium');
 destination(slug:string){return this.list('pages').some(p=>p['slug']===slug)?'/p/'+slug:''}
 changeLanguage(){
 this.lang.set(this.hi()?'en':'hi');
 if(!this.preview())sessionStorage.setItem('site-language',this.lang());
 }
 backToTop(){window.scrollTo({top:0,behavior:'smooth'})}
 readonly design=input<Design|null>();
 readonly editing=input(false);readonly selected=input('');
 readonly pick=output<Block>();readonly move=output<{event:DragEvent;list:Block[];index:number}>();
 readonly blocks=computed(()=>{const pages=this.design()?.pages;if(!pages)return [];
 const page=pages.find(x=>x.slug===(this.slug()||'home'));
 if(this.special()&&!this.editing()){
 const content=page?.blocks||[];
 const header=content.some(n=>n.key.startsWith('header-'))?[]:pages[0].blocks.filter(n=>n.key.startsWith('header-'));
 return [...header,...content.filter(n=>!n.key.startsWith('footer-'))];
 }
 return page?.blocks??pages[0].blocks.filter(x=>x.key.startsWith('header-'))});
 readonly footer=computed(()=>this.design()?.pages[0].blocks.find(n=>n.key.startsWith('footer-')));
 readonly dynamic=computed(()=>this.design()?.pages.some(p=>p.slug===this.slug()));

 readonly data=input.required<Content>();
 readonly template=input.required<string>();
 readonly preview=input(false);
 readonly slug=input('');
 readonly logo=input('');
 readonly media=input.required<(id:string)=>string>();
 readonly s=computed(()=>this.data().settings);
 readonly lang=signal('');
 readonly hi=computed(()=>(this.lang()||this.s()['language'])==='hi');
 readonly slide=signal(0);readonly paused=signal(false);readonly mobile=signal(false);readonly zoom=signal<Row|null>(null);
 readonly day=signal(new Date());
 readonly message=signal('');readonly busy=signal(false);
 readonly rich=rich;
 private http=inject(HttpClient);private sanitizer=inject(DomSanitizer);private title=inject(Title);private meta=inject(Meta);
 readonly form=inject(FormBuilder).nonNullable.group({kind:'admission',name:['',[Validators.required,Validators.minLength(2)]],email:['',[Validators.required,Validators.email]],phone:['',[Validators.pattern(/^\+?[\d -]{7,18}$/),Validators.required]],message:['',[Validators.required,Validators.minLength(3)]],company:''});
 readonly today=computed(()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(this.day()));
 readonly items=computed(()=>{
 const out:Record<string,Row[]>={};
 for(const [k,rows] of Object.entries(this.data().lists))out[k]=rows.filter(r=>r['active']==='1'&&r['public']==='1'&&(!['notices','banners'].includes(k)||((!r['start']||r['start']<=this.today())&&(!r['end']||r['end']>=this.today()))));
 out['notices']?.sort((a,b)=>Number(b['pinned']||0)-Number(a['pinned']||0)||Number(b['priority']||0)-Number(a['priority']||0));
 out['events']?.sort((a,b)=>Number(b['featured']||0)-Number(a['featured']||0)||(a['start']||'').localeCompare(b['start']||''));
 return out;
 });
 list(k:string){return this.items()[k]??[]}
 text(r:Row,k='title'){return (this.hi()&&r?.[k+'Hi'])||r?.[k]||''}
 tr(en:string,hi:string){return this.hi()?hi:en}
 readonly page=computed(()=>this.list('pages').find(p=>p['slug']===this.slug()));
 readonly banner=computed(()=>this.list('banners')[this.slide()]??this.list('banners')[0]);
 readonly columns=computed(()=>Array.from({length:Math.min(4,Math.max(1,Number(this.s()['columns'])||3))},(_,i)=>String(i+1)));
 readonly styles=computed(()=>{const s=this.s();return {'--cinematic-font':this.premium()?s['headingFont']:null,'--primary':s['primary'],'--secondary':s['secondary'],'--accent':s['accent'],'--bg':s['background'],'--head':s['headingFont'],'--body':s['bodyFont'],'--radius':s['radius']+'px','--button':s['button']==='pill'?'99px':s['button']==='square'?'0':'8px','--header':s['headerColor'],'--foot':s['footerColor'],'--footText':s['footerText']}});
 constructor(){
 effect(clean=>{
 if(this.preview())return;
 const sub=this.resultService.options.subscribe({next:options=>this.resultOptions.set(options),error:()=>this.resultOptions.set({exams:[],heading:'',headingHi:'',menu:false,alert:'',alertHi:''})});
 clean(()=>sub.unsubscribe());
 });
 effect(clean=>{
 const s=this.s();if(s['auto']!=='1'||this.paused()||this.list('banners').length<2||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const timer=setInterval(()=>this.next(1),Math.max(2,+s['duration']||6)*1000);
 clean(()=>clearInterval(timer));
 });
 effect(clean=>{const timer=setInterval(()=>this.day.set(new Date()),60000);clean(()=>clearInterval(timer))});
 effect(clean=>{
 if(this.preview())return;
 if(!this.lang())this.lang.set(sessionStorage.getItem('site-language')||'');
 const old=this.title.getTitle(),s=this.page()??this.s();
 this.title.setTitle(this.text(s,'seoTitle')||this.text(s));
 const tags=['description','keywords'].map((name,i)=>{const previous=this.meta.getTag('name="'+name+'"')?.content;this.meta.updateTag({name,content:this.text(s,i?'keywords':'seoDescription')});return {name,previous}});
 const og=['title','description','image'].map(key=>{
 const property='og:'+key;const old=this.meta.getTag('property="'+property+'"')?.content;
 const image=s['image']||this.banner()?.['image'];const content=key==='image'?(image?this.media()(image):this.logo()):key==='title'?this.title.getTitle():this.text(s,'seoDescription');
 this.meta.updateTag({property,content});return {property,old}});
 clean(()=>{for(const {property,old} of og)if(old==null)this.meta.removeTag('property="'+property+'"');else this.meta.updateTag({property,content:old})});
 const fav=document.createElement('link');if(this.s()['favicon']){fav.rel='icon';fav.href=this.media()(this.s()['favicon']);document.head.append(fav)}
 clean(()=>{fav.remove();this.title.setTitle(old);for(const t of tags)if(t.previous===undefined)this.meta.removeTag('name="'+t.name+'"');else this.meta.updateTag({name:t.name,content:t.previous})});
 });
 }
 next(n:number){const len=this.list('banners').length;if(len)this.slide.set((this.slide()+n+len)%len)}
 menu(pos:string,parent='',column=''){return this.list('menus').filter(x=>(this.preview()||x['url']!=='/results'||this.resultOptions()?.menu)&&x['position']===pos&&(x['parent']||'')===parent&&(!column||(x['column']||'1')===column))}
 href(r:Row){
 if(r['document'])return this.media()(r['document']);
 if(r['page'])return '/p/'+(this.list('pages').find(x=>x['id']===r['page'])?.['slug']??'');
 const url=r['url']||'#';return url.startsWith('#')&&this.slug()?'/'+url:url;
 }
 navigate(e:MouseEvent,r:Row){
 if(this.preview()){e.preventDefault();return}
 this.mobile.set(false);
 if(r['url']?.startsWith('#')&&!this.slug()){e.preventDefault();document.getElementById(r['url'].slice(1))?.scrollIntoView({behavior:'smooth'})}
 }
 private readonly embeds=new Map<string,ReturnType<DomSanitizer['bypassSecurityTrustResourceUrl']>>();
 embed(url:string){
 const video=url?.match(/^https:\/\/(?:www\.)?(youtube\.com\/watch\?v=|youtu\.be\/|vimeo\.com\/)([\w-]+)$/);
 const src=video?(video[1].startsWith('vimeo')?'https://player.vimeo.com/video/':'https://www.youtube-nocookie.com/embed/')+video[2]:/^https:\/\/www\.google\.com\/maps\/embed\?[^\s]+$/.test(url)?url:'';
 if(!src)return null; if(!this.embeds.has(src))this.embeds.set(src,this.sanitizer.bypassSecurityTrustResourceUrl(src));return this.embeds.get(src)!;
 }
 event(r:Row){
 const now=this.today()+'T'+this.day().toLocaleTimeString('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit'});
 return now<r['start']+'T'+(r['time']||'00:00')?this.tr('Upcoming','आगामी'):now>(r['end']||r['start'])+'T'+(r['endTime']||'23:59')?this.tr('Past','समाप्त'):this.tr('Ongoing','जारी')
 }
 @HostListener('document:keydown.escape') close(){this.expanded.set([]);this.zoom.set(null);this.mobile.set(false)}
 async submit(){
 if(this.preview()||this.form.invalid||this.busy())return;
 this.message.set('');this.busy.set(true);
 try{await firstValueFrom(this.http.post('/api/v1/public/website/enquiries',this.form.getRawValue()));this.form.reset();this.message.set(this.tr('Thank you. Your enquiry was received.','धन्यवाद। आपकी पूछताछ प्राप्त हुई।'))}
 catch{this.message.set(this.tr('Check your details or try again later.','जानकारी जाँचें या बाद में प्रयास करें।'))}finally{this.busy.set(false)}
 }
}
