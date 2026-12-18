import {db,id} from './teacher-lab/context.mjs';
import {demo,key} from '../dist/website/demo.js';
import {validate,catalog} from '../dist/website/catalog.js';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {randomBytes} from 'node:crypto';
import argon2 from 'argon2';
const file=homedir()+'/.smart-school-website-local.json';
if(!existsSync(file))writeFileSync(file,JSON.stringify({admin:randomBytes(15).toString('base64url')+'!7aA',school:randomBytes(15).toString('base64url')+'!7aA'}),{flag:'wx',mode:0o600});
const secrets=JSON.parse(readFileSync(file));
const schools=['green-valley-school','maple-grove-demo','riverbank-demo','teacher-lab','sunrise-public-school'];
const operator=id('website-platform');
function pdf(text){
 let out='%PDF-1.4\n';const offsets=[];
 const stream='BT /F1 16 Tf 44 720 Td ('+text+') Tj 0 -40 Td /F1 11 Tf (School office - Visit Monday to Friday from 9 am to 3 pm for assistance.) Tj ET';
 for(const [i,obj] of ['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream'].entries()){
 offsets.push(out.length);out+=(i+1)+' 0 obj\n'+obj+'\nendobj\n'}
 return Buffer.from(out+'xref\n0 6\n0000000000 65535 f \n'+offsets.map(v=>String(v).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+out.length+'\n%%EOF');
}
for(const [i,slug] of schools.entries()){
 const school=await db.school.findUniqueOrThrow({where:{slug,status:'ACTIVE'},include:{domains:true}});
 const schoolId=school.id,t=catalog[i],content=demo(t,school.name,schoolId);
 validate(content,t);
 const photos=[0,...Array.from({length:36},(_,j)=>j+2)];
 const first=[0,5,2,3,4][i];photos.splice(photos.indexOf(first),1);photos.unshift(first);
 const files=Array.from({length:40},(_,n)=>({id:key(schoolId+'media'+n),schoolId,mime:n<35?'image/webp':'application/pdf',data:n<35?readFileSync('../web/public/assets/website/'+photos[n]+'.webp'):pdf(school.name+' - '+content.lists.downloads[n-35].title)}));
 await db.$transaction(async tx=>{
 if(i===0){
 for(const [uid,email,secret,platformRole] of [[operator,'website-admin@example.test',secrets.admin,'SUPER_ADMIN'],[id('website-school'),'website-school@example.test',secrets.school,null]]){
 const existing=await tx.platformUser.findUnique({where:{email}});
 if(existing)assert(existing.id===uid&&await argon2.verify(existing.passwordHash,secret));
 else await tx.platformUser.create({data:{id:uid,email,platformRole,firstName:'Website',lastName:'Demo',passwordHash:await argon2.hash(secret)}});
 }
 const role=await tx.schoolRole.findFirstOrThrow({where:{schoolId,code:'SCHOOL_ADMIN'}});
 await tx.schoolMembership.createMany({data:[{schoolId,roleId:role.id,status:'ACTIVE',platformUserId:id('website-school')}],skipDuplicates:true});
 }
 if(!school.domains.some(d=>d.verifiedAt))await tx.schoolDomain.create({data:{schoolId,hostname:'website-'+slug+'.localhost',verifiedAt:new Date(),isPrimary:false}});
 if(await tx.website.findUnique({where:{schoolId}})){console.log('Preserved',slug);return}
 await tx.website.create({data:{schoolId,draft:content,live:content,assignedTemplate:t.id,liveTemplate:t.id,pending:false,publishedAt:new Date(),revision:2,assignments:{create:{actor:operator,template:t.id}},versions:{create:{revision:1,content,actor:operator,template:t.id}}}});
 for(const f of files)await tx.websiteAsset.create({data:f,select:{id:true}});
 await tx.websiteEnquiry.createMany({data:content.lists.faculty.map((r,j)=>({kind:'admission',name:r.title,email:'visitor'+j+'@example.test',phone:'000000000'+j,schoolId,message:'Please share the admission requirements for Class '+(j+1)+'.'}))});
 console.log(slug,t.id,files.length);
 },{timeout:30000});
}
await db.$disconnect();
