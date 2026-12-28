import { Injectable, signal } from '@angular/core';

/** What the « Poser une question » dialog says the question is about. */
export interface HelpQuestionContext {
  /** « Mon matériel » (an article or a screen); '' when asked from the front page of the help. */
  sujet: string;
}

/** The help reachable from any screen: the « Aide sur cet écran » panel and the « Poser une question » dialog, both hosted by the shell. */
@Injectable({ providedIn: 'root' })
export class HelpPanelService {
  readonly ouvert = signal(false);
  readonly question = signal<HelpQuestionContext | null>(null);
  /** Set at the first use: the shell only loads the panel's code then. */
  readonly sollicite = signal(false);

  ouvrir(): void {
    this.sollicite.set(true);
    this.ouvert.set(true);
  }

  fermer(): void {
    this.ouvert.set(false);
  }

  demander(sujet = ''): void {
    this.sollicite.set(true);
    this.ouvert.set(false);
    this.question.set({ sujet });
  }
}
