import {Routes} from '@angular/router';
export const publicRoutes:Routes=[{path:'',loadComponent:()=>import('./public').then(m=>m.PublicSite)}];
