import {Component,inject,input,signal} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {DatePipe} from '@angular/common';
import {firstValueFrom} from 'rxjs';
import {LanguageService} from '../../../../../core/i18n/language.service';
import {Template} from '../../../../public-website/models/site';
import {WebsiteView} from '../../../../public-website/shared/site';
interface Assignment{revision?:number;hostname?:string;assignedTemplate?:string;liveTemplate?:string;assignments?:{template:string;createdAt:string}[]}
@Component({selector:'website-gallery',templateUrl:'./gallery.html',styleUrl:'./gallery.scss',imports:[WebsiteView,DatePipe]})
export class TemplateGallery{
 readonly school=input.required<string>();
 private http=inject(HttpClient);
 readonly language=inject(LanguageService);
 readonly templates=signal<Template[]>([]);
 readonly current=signal<Assignment>({});
 readonly selected=signal<Template|null>(null);
 readonly width=signal(1280);
 readonly busy=signal(false);readonly error=signal(false);
 readonly root='/api/v1/platform/website/';
 readonly photo=()=>'/assets/website/'+({classic:0,modern:5,kids:2,digital:3,nature:4} as Record<string,number>)[this.selected()!.id]+'.webp';
 tr(en:string,hi:string){return this.language.currentLanguage()==='hi'?hi:en}
 label(key?:string){const t=this.templates().find(x=>x.id===key);return t?this.tr(t.name,t.hi):this.tr('Unassigned','आवंटित नहीं')}
 url(){return location.protocol+'//'+this.current().hostname+(location.port?':'+location.port:'')+'/'}
 async ngOnInit(){try{
 this.error.set(false);const [templates,current]=await Promise.all([firstValueFrom(this.http.get<Template[]>(this.root+'templates')),firstValueFrom(this.http.get<Assignment>(this.root+this.school()))]);this.templates.set(templates);this.current.set(current);
 }catch{this.error.set(true)}}
 async assign(t:Template){
 if(this.busy()||!confirm(this.tr('Assign '+t.name+'? The live site stays unchanged until the school publishes.','यह लेआउट आवंटित करें? स्कूल के प्रकाशन तक लाइव वेबसाइट नहीं बदलेगी।')))return;
 this.busy.set(true);this.error.set(false);
 try{this.current.set(await firstValueFrom(this.http.put<Assignment>(this.root+this.school(),{revision:this.current().revision??0,template:t.id})));this.selected.set(null)}
 catch{this.error.set(true)}finally{this.busy.set(false)}
 }
}
