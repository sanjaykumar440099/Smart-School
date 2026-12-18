import {inject,Injectable,signal,OnDestroy} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {firstValueFrom} from 'rxjs';
import {Workspace,Lead} from '../models/editor';
import {Content} from '../../../../../../web/src/app/features/public-website/models/site';
@Injectable()
export class WebsiteService implements OnDestroy{
 private http=inject(HttpClient);
 private root='/api/v1/school/website';
 readonly urls=signal<Record<string,string>>({});
 readonly asset=(id:string)=>this.urls()[id]||'';
 private destroyed=false;
 load(){return firstValueFrom(this.http.get<Workspace>(this.root))}
 save(content:Content,revision:number){return firstValueFrom(this.http.put<Workspace>(this.root+'/draft',{content,revision}))}
 action(path:string,revision:number){return firstValueFrom(this.http.post<Workspace>(this.root+'/'+path,{revision}))}
 async upload(file:Blob){
 const body=new FormData();body.append('file',file,'upload');
 const result=await firstValueFrom(this.http.post<{id:string}>(this.root+'/media',body));this.remember(result.id,file);return result.id;
 }
 private remember(id:string,data:Blob){if(!this.destroyed&&!this.asset(id))this.urls.update(all=>({...all,[id]:URL.createObjectURL(data)}))}
 async images(site:Content){
 const ids=[...new Set(JSON.stringify(site).match(/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}/g)??[])].filter(id=>!this.asset(id));
 await Promise.all(Array.from({length:4},async()=>{while(ids.length){const id=ids.shift()!;const data=await firstValueFrom(this.http.get(this.root+'/media/'+id,{responseType:'blob'}));this.remember(id,data)}}))
 }
 inbox(){return firstValueFrom(this.http.get<Lead[]>(this.root+'/enquiries'))}
 update(l:Lead){return firstValueFrom(this.http.patch(this.root+'/enquiries/'+l.id,{status:l.status,remarks:l.remarks,followUp:l.followUp||''}))}
 ngOnDestroy(){this.destroyed=true;Object.values(this.urls()).forEach(url=>URL.revokeObjectURL(url))}
}
