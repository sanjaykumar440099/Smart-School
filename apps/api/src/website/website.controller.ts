import {BadRequestException,Body,ConflictException,Controller,ForbiddenException,Get,Header,NotFoundException,Param,ParseUUIDPipe,Patch,Post,Put,Query,Req,Res,StreamableFile,UploadedFile,UseGuards,UseInterceptors} from '@nestjs/common';
import {ApiBearerAuth,ApiBody,ApiConsumes,ApiOperation,ApiProperty,ApiTags} from '@nestjs/swagger';
import {FileInterceptor} from '@nestjs/platform-express';
import {Throttle,SkipThrottle} from '@nestjs/throttler';
import {IsEmail,IsIn,IsInt,IsObject,IsString,MaxLength,Matches,Min,Length,IsOptional} from 'class-validator';
import type {Request,Response} from 'express';
import sharp from 'sharp';
import {PlatformPrismaService as DB} from '../database/platform-prisma.service.js';
import {PlatformAccessTokenGuard,type AuthenticatedPlatformRequest as Platform} from '../auth/platform-access-token.guard.js';
import {SchoolAccessTokenGuard,type AuthenticatedSchoolRequest as School} from '../auth/school-access-token.guard.js';
import {requestTenantHost} from '../security/tenant-host.js';
import {assets,catalog,initial,layout,renderable,validate,type Site,type Row} from './catalog.js';
import {demo} from './demo.js';
import type {Prisma} from '@smart-school/database-clients/platform';
const json=(v:Site)=>v as unknown as Prisma.InputJsonValue;
const site=(v:unknown)=>v as Site;
class Revision { @ApiProperty() @IsInt() @Min(0) revision:number }
class Assign extends Revision { @ApiProperty({enum:catalog.map(t=>t.id)}) @IsString() template:string }
class Draft extends Revision { @ApiProperty({type:Object,example:{settings:{title:'School'},lists:{}}}) @IsObject() content:Site }
class Enquiry {
 @ApiProperty() @IsIn(['admission','contact']) kind:string;
 @ApiProperty() @IsString() @Length(2,100) @Matches(/\S/) name:string;
 @ApiProperty() @IsEmail() @MaxLength(200) email:string;
 @ApiProperty() @Matches(/^\+?[\d -]{7,18}$/) @Matches(/(?:\d\D*){7}/) phone:string;
 @ApiProperty() @IsString() @Length(3,2000) @Matches(/\S/) message:string;
 @IsOptional() @IsIn(['']) company?:string;
}
class FollowUp{
 @ApiProperty() @IsIn(['NEW','CONTACTED','FOLLOW_UP','CONVERTED','CLOSED']) status:'NEW'|'CONTACTED'|'FOLLOW_UP'|'CONVERTED'|'CLOSED';
 @ApiProperty() @IsString() @MaxLength(4000) remarks:string;
 @ApiProperty() @Matches(/^(\d{4}-\d{2}-\d{2})?$/) followUp:string;
}
const domain={where:{verifiedAt:{not:null}},orderBy:{isPrimary:'desc' as const},select:{hostname:true},take:1};
const info={assignedTemplate:true,liveTemplate:true,revision:true,publishedAt:true,updatedAt:true,pending:true};
function tenant(r:School){if(r.schoolUser.role!=='SCHOOL_ADMIN')throw new ForbiddenException();return r.schoolUser.schoolId}
function stale():never{throw new ConflictException('Website changed. Reload before saving.')}
@ApiTags('Website • template assignment') @ApiBearerAuth() @UseGuards(PlatformAccessTokenGuard) @Controller('platform/website')
export class TemplateController{
 constructor(private db:DB){}
 @Get('templates') @ApiOperation({summary:'Available layouts with demonstration previews and capability schemas'})
 templates(){return catalog.map(t=>({...t,demo:demo(t,'Horizon Academy')}))}
 @Get(':schoolId') @ApiOperation({summary:'Read current assignment and layout history only'})
 async current(@Param('schoolId',ParseUUIDPipe) id:string){
 const row=await this.db.school.findUnique({where:{id},select:{domains:domain,website:{select:{...info,assignments:{orderBy:{createdAt:'desc'}}}}}});
 if(!row)throw new NotFoundException();return {hostname:row.domains[0]?.hostname,...row.website};
 }
 @Put(':schoolId') @ApiOperation({summary:'Assign a layout without modifying public content or draft'})
 async assign(@Param('schoolId',ParseUUIDPipe) schoolId:string,@Body() b:Assign,@Req() r:Platform){
 const t=layout(b.template);
 await this.db.$transaction(async tx=>{
 const school=await tx.school.findUnique({where:{id:schoolId},include:{branding:true}});
 if(!school)throw new NotFoundException();
 const old=await tx.website.findUnique({where:{schoolId},select:info});
 if((old?.revision??0)!==b.revision)stale();
 if(old?.assignedTemplate===t.id)return;
 if(old){if(!(await tx.website.updateMany({where:{schoolId,revision:b.revision},data:{assignedTemplate:t.id,pending:true,revision:{increment:1}}})).count)stale()}
 else {const draft=initial(t,school.name,school.branding as unknown as Row);draft.settings.language=school.branding?.defaultLanguage==='HI'?'hi':'en';
 if(!(await tx.website.createMany({data:[{schoolId,assignedTemplate:t.id,draft:json(draft)}],skipDuplicates:true})).count)stale()}
 await tx.websiteAssignment.create({data:{schoolId,actor:r.platformUser.id,template:t.id}});
 });return this.current(schoolId);
 }
}
async function file(db:DB,schoolId:string,id:string,res:Response){
 const asset=await db.websiteAsset.findFirst({where:{id,schoolId}});
 if(!asset)throw new NotFoundException();
 res.setHeader('Cross-Origin-Resource-Policy','cross-origin');res.setHeader('Cache-Control','private, no-store');
 return new StreamableFile(Buffer.from(asset.data),{type:asset.mime,disposition:asset.mime==='application/pdf'?'attachment; filename="school-document.pdf"':'inline'});
}
@ApiTags('Website • school administration') @ApiBearerAuth() @UseGuards(SchoolAccessTokenGuard) @Controller('school/website')
export class WebsiteController{
 constructor(private db:DB){}
 @Get() @ApiOperation({summary:'Assigned layout, draft, changes, version history and inbox totals'})
 async read(@Req() r:School){
 const schoolId=tenant(r);
 const row=await this.db.website.findUnique({where:{schoolId},select:{...info,draft:true,school:{select:{domains:domain}},versions:{orderBy:{revision:'desc'},select:{id:true,revision:true,template:true,createdAt:true}},assignments:{orderBy:{createdAt:'desc'},take:1}}});
 if(!row)return {assignedTemplate:null};
 const counts=await this.db.websiteEnquiry.groupBy({by:['kind'],where:{schoolId,status:'NEW'},_count:true});
 return {...row,template:layout(row.assignedTemplate),hostname:row.school.domains[0]?.hostname,counts:Object.fromEntries(counts.map(c=>[c.kind,c._count]))};
 }
 @Put('draft') @ApiOperation({summary:'Validate and save the ordered website document with optimistic concurrency'})
 async save(@Req() r:School,@Body() b:Draft){
 const schoolId=tenant(r),row=await this.db.website.findUnique({where:{schoolId},select:info});
 if(!row||row.revision!==b.revision)return stale();
 const t=layout(row.assignedTemplate);
 validate(b.content,t);
 const ids=assets(b.content);
 if(await this.db.websiteAsset.count({where:{schoolId,id:{in:ids}}})!==ids.length)throw new BadRequestException('Unknown media');
 if(!(await this.db.website.updateMany({where:{schoolId,revision:b.revision},data:{draft:json(b.content),pending:true,revision:{increment:1}}})).count)stale();return this.read(r);
 }
 @Post('publish') @ApiOperation({summary:'Atomically snapshot the saved draft using the assigned template'})
 async publish(@Req() r:School,@Body() b:Revision){
 const schoolId=tenant(r);
 await this.db.$transaction(async tx=>{
 const row=await tx.website.findUnique({where:{schoolId}});
 if(!row||row.revision!==b.revision||!row.pending)return stale();
 const t=layout(row.assignedTemplate);validate(site(row.draft),t);
 if(!(await tx.website.updateMany({where:{schoolId,revision:b.revision},data:{live:json(site(row.draft)),liveTemplate:t.id,pending:false,publishedAt:new Date(),revision:{increment:1}}})).count)stale();
 await tx.websiteVersion.create({data:{schoolId,revision:b.revision,actor:r.schoolUser.id,template:t.id,content:json(site(row.draft))}});
 });return this.read(r);
 }
 @Post('restore/:id') @ApiOperation({summary:'Copy a previously published version into the draft only'})
 async restore(@Req() r:School,@Param('id',ParseUUIDPipe) id:string,@Body() b:Revision){
 const old=await this.db.websiteVersion.findFirst({where:{id,schoolId:tenant(r)}});
 if(!old)throw new NotFoundException();return this.save(r,{revision:b.revision,content:site(old.content)});
 }
 @Post('media') @ApiConsumes('multipart/form-data') @ApiBody({schema:{type:'object',properties:{file:{type:'string',format:'binary'}}}})
 @ApiOperation({summary:'Upload an image or PDF, up to 8 MiB'})
 @UseInterceptors(FileInterceptor('file',{limits:{fileSize:8388608,files:1}}))
 async upload(@Req() r:School,@UploadedFile() upload?:{buffer:Buffer}){
 const schoolId=tenant(r);
 if(!upload?.buffer?.length)throw new BadRequestException();
 let data=upload.buffer,mime='application/pdf';
 if(!data.subarray(0,5).equals(Buffer.from('%PDF-'))){try{
 const img=sharp(data,{limitInputPixels:32000000});if(!['jpeg','png','webp','avif','heif'].includes((await img.metadata()).format??''))throw Error();
 data=await img.rotate().resize({width:1920,height:1600,fit:'inside',withoutEnlargement:true}).webp({quality:83}).toBuffer();mime='image/webp';
 }catch{throw new BadRequestException('Unsupported image')}}
 return this.db.websiteAsset.create({data:{schoolId,mime,data:new Uint8Array(data)},select:{id:true,mime:true}});
 }
 @Get('media/:id') @ApiOperation({summary:'Read a private preview asset'})
 media(@Req() r:School,@Param('id',ParseUUIDPipe) id:string,@Res({passthrough:true}) res:Response){return file(this.db,tenant(r),id,res)}
 @Get('enquiries') @ApiOperation({summary:'School admission and contact inbox'})
 inbox(@Req() r:School){return this.db.websiteEnquiry.findMany({where:{schoolId:tenant(r)},orderBy:{createdAt:'desc'}})}
 @Patch('enquiries/:id') @ApiOperation({summary:'Update status, internal remarks and follow-up date'})
 async update(@Req() r:School,@Param('id',ParseUUIDPipe) id:string,@Body() b:FollowUp){
 const followUp=b.followUp?new Date(b.followUp):null;
 if(followUp&&(isNaN(+followUp)||followUp.toISOString().slice(0,10)!==b.followUp))throw new BadRequestException();
 if(!(await this.db.websiteEnquiry.updateMany({where:{schoolId:tenant(r),id},data:{...b,followUp}})).count)throw new NotFoundException();
 return {id};
 }
}
@ApiTags('Public school website') @Controller('public/website')
export class PublicWebsiteController{
 constructor(private db:DB){}
 private async current(r:Request,host?:string){
 const hostname=requestTenantHost(r,host).toLowerCase().replace(/\.$/,'');
 const row=await this.db.website.findFirst({where:{school:{status:'ACTIVE',domains:{some:{hostname,verifiedAt:{not:null}}}}},select:{schoolId:true,live:true,liveTemplate:true,publishedAt:true}});
 if(!row?.live||!row.liveTemplate)throw new NotFoundException();
 return {...row,content:renderable(site(row.live),layout(row.liveTemplate))};
 }
 @Get() @Header('Cache-Control','no-store') @ApiOperation({summary:'Published site for the verified hostname. No ERP, draft or enquiry data.'})
 async view(@Req() r:Request){const {content,liveTemplate,publishedAt}=await this.current(r);return {content,template:liveTemplate,publishedAt}}
 @Get('media/:id') @SkipThrottle() @ApiOperation({summary:'Serve only assets referenced by active published records'})
 async media(@Req() r:Request,@Param('id',ParseUUIDPipe) id:string,@Query('tenantHost') host:string,@Res({passthrough:true}) res:Response){
 const row=await this.current(r,host);if(!assets(row.content).includes(id))throw new NotFoundException();return file(this.db,row.schoolId,id,res)
 }
 @Post('enquiries') @Throttle({default:{ttl:60000,limit:5}}) @ApiOperation({summary:'Submit a rate-limited admission or contact enquiry'})
 async submit(@Req() r:Request,@Body() b:Enquiry){
 const {schoolId}=await this.current(r);
 const {kind,name,email,phone,message}=b;
 if(await this.db.websiteEnquiry.count({where:{schoolId,email,message,createdAt:{gte:new Date(Date.now()-60000)}}}))throw new ConflictException();
 await this.db.websiteEnquiry.create({data:{schoolId,kind,name,email,phone,message}});return {accepted:true};
 }
}
