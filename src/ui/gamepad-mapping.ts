// Controller mapping page: lists the connected controllers and lets each button be set to a game action.
// The mapping is saved in the browser and applies to every controller (in two-player mode to both players).
import {
  ACTIONS, DEFAULT_MAPPING, MAPPABLE_BUTTONS, parseMapping, type Action, type Button, type GamepadMapping,
} from '../gamepad-layouts';
import type { ControllerInfo, GamepadControls } from './gamepad-controls';
import './gamepad-mapping.css';

const STORAGE_KEY = 'oslostil-gamepad-mapping';
const NONE = '';

export function loadMapping(): GamepadMapping {
  let stored: string | null = null;
  try { stored = localStorage.getItem(STORAGE_KEY); } catch { /* storage blocked */ }
  return parseMapping(stored);
}

function saveMapping(mapping: GamepadMapping): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(mapping));
    return true;
  } catch {
    return false;
  }
}

export class GamepadMappingPage {
  readonly dialog = document.createElement('dialog');
  private readonly list = document.createElement('ul');
  private readonly empty = document.createElement('p');
  private readonly status = document.createElement('p');
  private readonly selects = new Map<Button, HTMLSelectElement>();
  private readonly rows = new Map<Button, HTMLTableRowElement>();
  private mapping: GamepadMapping;
  private shownControllers = '';
  private shownPressed = '';

  constructor(private readonly gamepad: GamepadControls, private readonly onChange: (mapping: GamepadMapping) => void) {
    this.mapping = loadMapping();
    this.dialog.className = 'gamepad-mapping';
    this.dialog.setAttribute('aria-labelledby', 'gamepad-mapping-title');

    const title = document.createElement('h2');
    title.id = 'gamepad-mapping-title';
    title.textContent = 'Kontrolleroppsett';

    const controllersTitle = document.createElement('h3');
    controllersTitle.id = 'gamepad-mapping-controllers';
    controllersTitle.textContent = 'Tilkoblede kontrollere';
    this.list.setAttribute('aria-labelledby', controllersTitle.id);
    this.empty.className = 'gamepad-mapping-empty';
    this.empty.textContent = 'Ingen kontroller funnet. Koble til en kontroller og trykk en knapp på den.';

    const table = document.createElement('table');
    table.createCaption().textContent = 'Knapper (gjelder alle kontrollere)';
    const head = table.createTHead().insertRow();
    for (const label of ['Knapp', 'Funksjon']) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = label;
      head.append(th);
    }
    const body = table.createTBody();
    for (const button of MAPPABLE_BUTTONS) {
      const row = body.insertRow();
      const th = document.createElement('th');
      th.scope = 'row';
      th.textContent = button.label;
      if (button.aria !== button.label) th.setAttribute('aria-label', button.aria);
      const select = document.createElement('select');
      select.id = `gamepad-mapping-${button.id}`;
      select.setAttribute('aria-label', `Funksjon for ${button.aria}-knappen`);
      select.append(new Option('– ingen –', NONE), ...ACTIONS.map((a) => new Option(a.label, a.id)));
      select.addEventListener('change', () => {
        if (select.value === NONE) delete this.mapping[button.id];
        else this.mapping[button.id] = select.value as Action;
        this.apply(`${button.aria}: ${select.selectedOptions[0].text}.`);
      });
      row.insertCell().append(select);
      row.prepend(th);
      this.selects.set(button.id, select);
      this.rows.set(button.id, row);
    }
    const fixed = body.insertRow();
    const fixedTh = document.createElement('th');
    fixedTh.scope = 'row';
    fixedTh.textContent = 'Pilkors / stikke';
    fixed.append(fixedTh);
    fixed.insertCell().textContent = 'Løp, ↑ hopp, ↓ skli/ned (fast)';

    const actions = document.createElement('div');
    actions.className = 'gamepad-mapping-actions';
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.textContent = 'Tilbakestill til standard';
    reset.addEventListener('click', () => {
      this.mapping = { ...DEFAULT_MAPPING };
      this.apply('Tilbakestilt til standardoppsett.');
    });
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'Lukk';
    close.addEventListener('click', () => this.dialog.close());
    actions.append(reset, close);

    this.status.className = 'gamepad-mapping-status';
    this.status.setAttribute('role', 'status');

    const hint = document.createElement('p');
    hint.className = 'gamepad-mapping-hint';
    hint.textContent = 'Trykk en knapp på kontrolleren for å se hvilken rad den hører til. Oppsettet lagres i denne nettleseren.';

    this.dialog.append(title, controllersTitle, this.list, this.empty, hint, table, actions, this.status);
    document.body.append(this.dialog);
    this.showMapping();
    this.onChange(this.mapping);
  }

  get open(): boolean { return this.dialog.open; }

  show(): void {
    if (this.dialog.open) return;
    this.status.textContent = '';
    this.shownControllers = this.shownPressed = '';
    this.render();
    this.dialog.showModal();
  }

  /** Keeps the controller list and the pressed-button highlight up to date; call once per frame. */
  tick(): void {
    if (this.dialog.open) this.render();
  }

  private render(): void {
    const controllers = this.gamepad.controllers;
    const key = JSON.stringify(controllers);
    if (key !== this.shownControllers) {
      this.shownControllers = key;
      this.list.replaceChildren(...controllers.map((c) => {
        const li = document.createElement('li');
        li.textContent = describe(c);
        return li;
      }));
      this.list.hidden = !controllers.length;
      this.empty.hidden = !!controllers.length;
    }
    const pressed = [...this.gamepad.pressed].sort().join();
    if (pressed !== this.shownPressed) {
      this.shownPressed = pressed;
      for (const [button, row] of this.rows) row.classList.toggle('pressed', this.gamepad.pressed.has(button));
    }
  }

  private apply(message: string): void {
    this.showMapping();
    this.onChange(this.mapping);
    this.status.textContent = saveMapping(this.mapping) ? message : `${message} Kunne ikke lagre i nettleseren.`;
  }

  private showMapping(): void {
    for (const [button, select] of this.selects) select.value = this.mapping[button] ?? NONE;
  }
}

function describe(c: ControllerInfo): string {
  const name = c.id.replace(/\s*\(.*\)\s*$/, '') || 'Ukjent kontroller';
  const state = c.state === 'off' ? 'slått av (ugyldige data)'
    : c.state === 'settling' ? 'kobler til …'
    : c.player ? `spiller ${c.player}` : 'tilkoblet';
  return `${c.index + 1}. ${name} – ${state}${c.standard ? '' : ' (Switch-rekkefølge)'}`;
}
