import { ChangeDetectionStrategy, Component, input, model, signal } from '@angular/core';
import { compressToSquare, dataUrlBytes, ImageCompressError } from '../../core/utils/image-compress';
import { Avatar } from '../../shared/ui/avatar';
import { Icon } from '../../shared/ui/icon';

@Component({
  selector: 'app-photo-picker',
  imports: [Avatar, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fieldset class="flex flex-col items-center gap-4">
      <legend class="field-label text-center w-full mb-3">Foto</legend>
      <app-avatar [name]="name() || '?'" [photo]="photo()" [size]="136" [sizeSm]="168" [ring]="true" [alt]="false" />
      @if (processing()) {
        <p role="status" class="text-lg">Preparando a foto…</p>
      } @else if (photo()) {
        <p class="text-tinta-suave text-base">Foto pronta ({{ sizeKb() }} KB)</p>
      }
      <p class="field-error" role="alert">{{ error() }}</p>

      <input #file id="foto-input" type="file" accept="image/*" class="sr-only" (change)="onFile(file)" />
      <div class="w-full flex flex-col sm:flex-row gap-3">
        <label for="foto-input" class="btn btn-secondary flex-1" [class.is-disabled]="processing()">
          <app-icon name="camera" />
          <span>{{ photo() ? 'Trocar foto' : 'Escolher foto' }}</span>
        </label>
        @if (photo()) {
          <button type="button" class="btn btn-ghost flex-1" (click)="clear()" [disabled]="processing()">
            <app-icon name="trash" />
            <span>Remover foto</span>
          </button>
        }
      </div>
      <p class="text-tinta-suave text-base text-center">
        No celular você pode tirar uma foto na hora ou escolher da galeria. Ela é recortada no meio e diminuída
        automaticamente.
      </p>
    </fieldset>
  `,
})
export class PhotoPicker {
  readonly photo = model<string | null>(null);
  readonly name = input('');
  protected readonly processing = signal(false);
  protected readonly error = signal('');
  protected readonly sizeKb = () => {
    const p = this.photo();
    return p ? Math.round(dataUrlBytes(p) / 1024) : 0;
  };

  protected async onFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.processing.set(true);
    this.error.set('');
    try {
      this.photo.set(await compressToSquare(file));
    } catch (e) {
      this.error.set(
        e instanceof ImageCompressError ? e.message : 'Não conseguimos abrir essa foto. Tente outra.',
      );
    } finally {
      this.processing.set(false);
    }
  }

  protected clear(): void {
    this.photo.set(null);
    this.error.set('');
  }
}
