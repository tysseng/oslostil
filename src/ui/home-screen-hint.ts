// Phones whose browser cannot go fullscreen (iPhone: Safari and every other iOS browser) keep their tabs
// and address bar. On the first page we offer the way out: add the game to the home screen, which opens it
// without any browser bars, or keep playing in the browser.
import './home-screen-hint.css';

const STORAGE_KEY = 'oslostil-home-screen-hint';

/** True when the page runs as an installed home-screen app rather than in a browser tab. */
export function installed(): boolean {
  return matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export class HomeScreenHint {
  readonly dialog = document.createElement('dialog');
  private readonly offer = document.createElement('div');
  private readonly steps = document.createElement('div');
  private done: boolean;

  constructor() {
    let dismissed = false;
    try { dismissed = sessionStorage.getItem(STORAGE_KEY) === 'browser'; } catch { /* storage blocked: ask again */ }
    this.done = dismissed || document.fullscreenEnabled || installed();

    this.dialog.className = 'home-screen-hint';
    this.dialog.setAttribute('aria-labelledby', 'home-screen-hint-title');
    const title = document.createElement('h2');
    title.id = 'home-screen-hint-title';
    title.textContent = 'Fullskjerm?';

    const why = document.createElement('p');
    why.textContent = 'Nettleseren lar ikke spillet skjule faner og adresselinje.';
    const add = this.button('Legg til på Hjem-skjerm for fullskjerm', () => this.showSteps());
    add.classList.add('home-screen-hint-primary');
    this.offer.className = 'home-screen-hint-actions';
    this.offer.append(add, this.button('Spill i nettleseren', () => this.playInBrowser()));

    const list = document.createElement('ol');
    for (const text of [
      'Trykk på Del-knappen (firkant med pil opp). Ser du den ikke, trykk på ··· først.',
      'Velg «Legg til på Hjem-skjerm».',
      'Åpne Oslostil fra ikonet på Hjem-skjermen.',
    ]) {
      const li = document.createElement('li');
      li.textContent = text;
      list.append(li);
    }
    const stepActions = document.createElement('div');
    stepActions.className = 'home-screen-hint-actions';
    stepActions.append(this.button('Tilbake', () => this.showOffer()), this.button('Spill i nettleseren', () => this.playInBrowser()));
    this.steps.append(list, stepActions);
    this.steps.hidden = true;

    this.dialog.append(title, why, this.offer, this.steps);
    // Esc or the back gesture counts as «play in the browser»
    this.dialog.addEventListener('cancel', () => this.remember());
    document.body.append(this.dialog);
  }

  get open(): boolean { return this.dialog.open; }

  /** Opens the hint the first time it applies; call once per frame with whether the first page is showing. */
  tick(firstPage: boolean): void {
    if (this.done || !firstPage) return;
    this.done = true;
    this.showOffer();
    this.dialog.showModal();
  }

  private button(label: string, onClick: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('click', onClick);
    return b;
  }

  private showOffer(): void {
    this.offer.hidden = false;
    this.steps.hidden = true;
    this.offer.querySelector('button')?.focus();
  }

  private showSteps(): void {
    this.offer.hidden = true;
    this.steps.hidden = false;
    this.steps.querySelector('button')?.focus();
  }

  private playInBrowser(): void {
    this.remember();
    this.dialog.close();
  }

  private remember(): void {
    try { sessionStorage.setItem(STORAGE_KEY, 'browser'); } catch { /* ask again next time */ }
  }
}
