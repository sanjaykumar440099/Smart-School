import {inject,Injectable,signal,OnDestroy} from '@angular/core';
import {HttpClient,HttpErrorResponse} from '@angular/common/http';
import {firstValueFrom,retry,throwError,timer,takeUntil,Subject} from 'rxjs';
import {Workspace,Lead} from '../models/editor';
import {Content} from '../../../../../../web/src/app/features/public-website/models/site';
@Injectable()
export class WebsiteService implements OnDestroy{
 private http=inject(HttpClient);
 private root='/api/v1/school/website';
 readonly photos=signal<Record<string,string>>({});
 readonly urls=signal<Record<string,string>>({});
 readonly asset=(id:string)=>this.urls()[id]||'';
 private destroyed=false;
 private readonly stop = new Subject<void>();
 private async loadPreview(id:string) {
   const request = this.http.get(this.root+'/media/'+id,{responseType:'blob'}).pipe(
     retry({count:1, delay:(error:unknown)=>{
       if(!(error instanceof HttpErrorResponse) || error.status!==429) return throwError(()=>error);
       const seconds = Number(error.headers.get('Retry-After'));
       return timer((Number.isFinite(seconds)&&seconds>0 ? seconds : 60)*1000+250);
     }}),
     takeUntil(this.stop)
   );
   const data = await firstValueFrom(request,{defaultValue:null});
   if(data) this.remember(id,data);
 }
 load(){return firstValueFrom(this.http.get<Workspace>(this.root))}
 save(content:Content,revision:number){return firstValueFrom(this.http.put<Workspace>(this.root+'/draft',{content,revision}))}
 action(path:string,revision:number){return firstValueFrom(this.http.post<Workspace>(this.root+'/'+path,{revision}))}
 async upload(file:Blob){
 const body=new FormData();body.append('file',file,'upload');
 const result=await firstValueFrom(this.http.post<{id:string}>(this.root+'/media',body));this.remember(result.id,file);return result.id;
 }
 private remember(id:string,data:Blob){if(this.destroyed||this.asset(id))return;const url=URL.createObjectURL(data);if(data.type.startsWith("image/"))this.photos.update(all=>({...all,[id]:url}));this.urls.update(all=>({...all,[id]:url}))}
 readonly index=signal<{id:string;mime:string;createdAt:string}[]>([]);
 async images(site:Content,all=false){
 const assets=await firstValueFrom(this.http.get<{id:string;mime:string;createdAt:string}[]>(this.root+'/media'));
 this.index.set(assets);const used=new Set(JSON.stringify(site).match(/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}/g)??[]);const ids=assets.filter(a=>(used.has(a.id)||all)&&a.mime.startsWith("image/")).map(a=>a.id).filter(id=>!this.asset(id));
 await Promise.all(Array.from({length:4},async()=>{while(ids.length&&!this.destroyed){const id=ids.shift()!;await this.loadPreview(id)}}))
 }
 inbox(){return firstValueFrom(this.http.get<Lead[]>(this.root+'/enquiries'))}
 update(l:Lead){return firstValueFrom(this.http.patch(this.root+'/enquiries/'+l.id,{status:l.status,remarks:l.remarks,followUp:l.followUp||''}))}
 ngOnDestroy(){this.destroyed=true;this.stop.next();this.stop.complete();Object.values(this.urls()).forEach(url=>URL.revokeObjectURL(url))}
}
