import { Injectable, signal } from '@angular/core';
import type { DrawReport } from '../../core/utils/draw-check';
import { readSessionJson, removeSessionKey, writeSessionJson } from '../../core/utils/storage';
import type { DrawKind } from '../../shared/ui/draw-status-card';

export interface DrawStatusEntry {
  kind: DrawKind;
  report: DrawReport;
}

const KEY = 'amigo-secreto:admin:ultimo-status-sorteio';

/**
 * Último "Status do sorteio" da sessão (fica visível até o organizador fechar).
 * Guarda só o relatório agregado — nenhum ID, nome ou par.
 */
@Injectable({ providedIn: 'root' })
export class DrawStatusStore {
  readonly last = signal<DrawStatusEntry | null>(readSessionJson<DrawStatusEntry | null>(KEY, null));

  record(entry: DrawStatusEntry): void {
    this.last.set(entry);
    writeSessionJson(KEY, entry);
  }

  dismiss(): void {
    this.last.set(null);
    removeSessionKey(KEY);
  }
}
