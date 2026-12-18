import {Component,inject,signal} from '@angular/core';
import {ActivatedRoute} from '@angular/router';
import {HttpClient} from '@angular/common/http';
import {environment} from '../../../environments/environment';
import {TenantBrandingService} from '../../core/tenant/tenant-branding.service';
import {WebsiteView} from '../../../../../web/src/app/features/public-website/shared/site';
import {Published} from '../../../../../web/src/app/features/public-website/models/site';
import {HomePage} from '../site/home/home.page';
@Component({selector:'public-school-site',imports:[WebsiteView,HomePage],templateUrl:'./public.html',styleUrl:'./public.scss'})
export class PublicSite{
 readonly brand=inject(TenantBrandingService);
 readonly slug=inject(ActivatedRoute).snapshot.paramMap.get('slug')||'';
 readonly site=signal<Published|null>(null);
 readonly fallback=signal(false);
 readonly asset=(id:string)=>environment.apiUrl+'/public/website/media/'+id+'?tenantHost='+encodeURIComponent(location.hostname);
 constructor(){
 const http=inject(HttpClient);
 if(['localhost','127.0.0.1'].includes(location.hostname)){this.fallback.set(true);return}
 http.get<Published>('/api/v1/public/website').subscribe({next:v=>this.site.set(v),error:()=>this.fallback.set(true)});
 }
}
