import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Matches,
  IsISO8601,
  IsIn,
} from 'class-validator';
export class ResultConfig {
  @ApiProperty() @IsBoolean() enabled = false;
  @ApiProperty() @IsBoolean() menu = false;
  @ApiProperty() @IsBoolean() download = true;
  @ApiProperty() @IsBoolean() print = true;
  @ApiProperty() @IsBoolean() attendance = true;
  @ApiProperty() @IsBoolean() grades = true;
  @ApiProperty() @IsBoolean() rank = false;
  @ApiProperty() @IsBoolean() teacher = true;
  @ApiProperty() @IsBoolean() principal = true;
  @ApiProperty() @IsBoolean() affiliation = true;
  @ApiProperty() @IsBoolean() photo = false;
  @ApiProperty() @IsBoolean() announce = false;
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('4', { each: true })
  exams: string[] = [];
  @ApiProperty() @IsISO8601() from = new Date().toISOString();
  @ApiProperty({ required: false }) @IsOptional() @IsISO8601() until?: string;
  @ApiProperty() @IsIn(['parent']) verification = 'parent';
  @ApiProperty() @IsString() @MaxLength(300) heading = '';
  @ApiProperty() @IsString() @MaxLength(300) headingHi = '';
  @ApiProperty() @IsString() @MaxLength(300) footer = '';
  @ApiProperty() @IsString() @MaxLength(300) footerHi = '';
  @ApiProperty() @IsString() @MaxLength(300) alert = '';
  @ApiProperty() @IsString() @MaxLength(300) alertHi = '';
  @ApiProperty() @IsString() @MaxLength(300) affiliationNumber = '';
  @ApiProperty() @IsString() @MaxLength(300) registrationNumber = '';
  @ApiProperty()
  @IsString()
  @MaxLength(36000)
  @Matches(/^(?:data:image\/(?:png|webp|jpeg);base64,[A-Za-z0-9+/=]+)?$/)
  signature = '';
  @ApiProperty()
  @IsString()
  @MaxLength(36000)
  @Matches(/^(?:data:image\/(?:png|webp|jpeg);base64,[A-Za-z0-9+/=]+)?$/)
  seal = '';
}
export class SearchResult {
  @ApiProperty() @IsUUID() yearId: string;
  @ApiProperty() @IsUUID() examId: string;
  @ApiProperty() @IsUUID() classId: string;
  @ApiProperty() @IsUUID() sectionId: string;
  @ApiProperty() @IsUUID() studentId: string;
  @ApiProperty() @IsString() @MaxLength(64) @Matches(/\S/) identifier: string;
  @ApiProperty() @IsIn(['en', 'hi']) language: string;
}
export function settings(value: unknown): ResultConfig {
  return Object.assign(new ResultConfig(), value);
}
export function available(c: ResultConfig, now = Date.now()) {
  return (
    c.enabled &&
    Date.parse(c.from) <= now &&
    (!c.until || now < Date.parse(c.until))
  );
}
export function localName(name: string, hi: boolean) {
  const labels: Record<string, string> = {
    English: 'अंग्रेज़ी',
    Hindi: 'हिन्दी',
    Science: 'विज्ञान',
    Mathematics: 'गणित',
    'Social Science': 'सामाजिक विज्ञान',
    Computer: 'कंप्यूटर',
    'Annual Examination': 'वार्षिक परीक्षा',
    'Half-Yearly Examination': 'अर्धवार्षिक परीक्षा',
    'Unit Test 1': 'इकाई परीक्षा १',
    'Unit Test 2': 'इकाई परीक्षा २',
  };
  return hi ? labels[name] || name.replace(/^Class /, 'कक्षा ') : name;
}
