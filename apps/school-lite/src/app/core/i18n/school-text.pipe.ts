import { Pipe, PipeTransform } from '@angular/core';

type ContentField = 'title' | 'body' | 'instructions' | 'description';
export type ContentTranslation = { language: string } & Partial<Record<ContentField, string | null>>;

@Pipe({ name: 'schoolText' })
export class SchoolTextPipe implements PipeTransform {
  transform(original: string | null, translations: ContentTranslation[] | undefined,
    language: string, field: ContentField): string {
    return translations?.find(row => row.language === language)?.[field] || original || '';
  }
}
