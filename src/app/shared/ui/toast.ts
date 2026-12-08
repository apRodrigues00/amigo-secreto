import { ChangeDetectionStrategy, Component, Injectable, inject, signal } from '@angular/core';
import { Icon } from './icon';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'error' | 'info';
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private seq = 0;
  readonly messages = signal<ToastMessage[]>([]);

  show(text: string, tone: ToastMessage['tone'] = 'success', ms = 3500): void {
    const id = ++this.seq;
    this.messages.update((list) => [...list.slice(-2), { id, text, tone }]);
    setTimeout(() => this.dismiss(id), ms);
  }

  dismiss(id: number): void {
    this.messages.update((list) => list.filter((m) => m.id !== id));
  }
}

@Component({
  selector: 'app-toasts',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="toasts" role="status" aria-live="polite">
      @for (m of toasts.messages(); track m.id) {
        <div class="toast" [class.toast-error]="m.tone === 'error'" animate.enter="toast-in" animate.leave="toast-out">
          <app-icon [name]="m.tone === 'error' ? 'alert' : 'check'" />
          <span class="flex-1">{{ m.text }}</span>
          <button type="button" class="toast-close" (click)="toasts.dismiss(m.id)">
            <app-icon name="x" [size]="20" />
            <span>Fechar</span>
          </button>
        </div>
      }
    </div>
  `,
})
export class Toasts {
  protected readonly toasts = inject(ToastService);
}
