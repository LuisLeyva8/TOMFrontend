import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'encodeUri',
  standalone: false
})
export class EncodeUriPipe implements PipeTransform {
  transform(value: string): string {
    if (!value) return '';
    return encodeURIComponent(value);
  }
}
