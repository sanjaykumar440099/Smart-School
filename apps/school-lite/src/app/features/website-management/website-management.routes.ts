import {Routes} from '@angular/router';
import {tools} from './models/editor';
export const websiteRoutes:Routes=[
 {path:'',pathMatch:'full',redirectTo:'dashboard'},
 {path:'result-settings',loadComponent:()=>import('./result-settings/result-settings').then(m=>m.ResultSettings)},
 {matcher:segments=>segments.length===1&&tools.some(([k])=>k===segments[0].path)?{consumed:segments,posParams:{tool:segments[0]}}:null,loadComponent:()=>import('./editor').then(m=>m.WebsiteEditor)}
];
