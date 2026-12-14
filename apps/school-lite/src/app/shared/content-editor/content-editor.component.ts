import { Component, contentChild, ElementRef, input, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
  selector: 'app-content-editor',
  imports: [TranslatePipe],
  templateUrl: './content-editor.component.html',
  styleUrl: './content-editor.component.scss',
})
export class ContentEditorComponent {
  readonly text = input.required<string>();
  readonly labelKey = input.required<string>();
  readonly fieldId = input.required<string>();
  readonly language = input.required<'hi' | 'en'>();
  readonly limit = input.required<number>();
  readonly preview = signal(false);
  readonly limitReached = signal(false);
  private readonly area = contentChild.required<ElementRef<HTMLTextAreaElement>>('writingArea');

  addList(numbered: boolean): void {
    const area = this.area().nativeElement;
    const start = area.selectionStart;
    const end = area.selectionEnd;
    const first = area.value.slice(0, start).lastIndexOf('\n') + 1;
    const block = area.value.slice(first, end);
    const suffix = block.endsWith('\n') ? '\n' : '';
    const lines = (suffix ? block.slice(0, -1) : block).split('\n');
    const list = lines.map((line, index) => (numbered ? (index + 1) + '. ' : '• ') + line).join('\n') + suffix;
    if (area.value.length + list.length - block.length > this.limit()) {
      this.limitReached.set(true);
      return;
    }
    area.setRangeText(list, first, end, 'end');
    area.dispatchEvent(new Event('input', { bubbles: true }));
    area.focus();
  }
}
