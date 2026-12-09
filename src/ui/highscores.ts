import { INITIALS_SECONDS, INTRO_SECONDS, SCORES_SECONDS } from '../config';
import type { Game } from '../game';
import { SCORE_LIMIT as LIMIT, type Highscore, type Scoreboard, type SubmitResult } from '../scoreboard';
import './highscores.css';

export type EntryKey = 'up' | 'down' | 'left' | 'right' | 'enter';

export class Highscores {
  private readonly el = document.createElement('section');
  private readonly entry: HTMLElement;
  private readonly input: HTMLElement;
  private initials = 'A__';
  private readonly letters: HTMLElement[];
  private letterIndex = 0;
  private readonly score: HTMLElement;
  private readonly rows: HTMLElement;
  private readonly table: HTMLTableElement;
  private readonly heading: HTMLElement;
  private readonly placement: HTMLElement;
  private readonly status: HTMLElement;
  private readonly timer: HTMLElement;
  private active = false;
  private returnAt: number | null = null;
  /** when the initials are submitted as they stand */
  private entryDeadline = 0;
  private saving = false;
  /** bumped whenever the screen is left, so a late server reply is ignored */
  private visit = 0;
  /** last activity on the intro; the table shows after INTRO_SECONDS without any */
  private introSince = 0;
  /** when the intro's table hands back to the intro; null while it is not showing */
  private showcaseUntil: number | null = null;
  /**
   * The other player's entry in a duel. Both enter initials at the same time, and the screen is only left
   * once both are done. Only player 1's entry leaves it (and owns the intro's table); player 2's asks it to.
   */
  partner: Highscores | null = null;

  /** `player` 2 is the second screen in a duel: it never takes the keyboard focus, its keys come from press(). */
  constructor(private readonly game: Game, screen: HTMLElement, private readonly board: Scoreboard, private readonly player: 1 | 2 = 1) {
    if (player === 1) {
      const activity = () => { this.introSince = performance.now(); };
      addEventListener('keydown', activity, { capture: true });
      addEventListener('pointerdown', activity, { capture: true });
    }
    const id = player === 1 ? '' : `-${player}`;
    this.el.className = 'highscores';
    this.el.hidden = true;
    this.el.setAttribute('aria-label', 'Highscores');
    this.el.innerHTML = `
      <h2>HIGHSCORE</h2>
      <div class="score-placement"></div>
      <div class="initials-entry">
        <div class="score-entry"><div id="score-initials${id}" class="arcade-initials" tabindex="${player === 1 ? 0 : -1}" role="textbox"
          aria-label="Tre initialer" aria-describedby="initials-help${id}"><div class="initials-letters" aria-hidden="true"><span></span><span></span><span></span></div></div>
          <span class="current-score"></span></div>
        <div id="initials-help${id}" class="initials-help">OPP/NED: BOKSTAV &nbsp; VENSTRE/HØYRE: PLASS</div>
        <div class="initials-timer" aria-hidden="true"></div>
      </div>
      <table><thead><tr><th scope="col">PLACE</th><th scope="col">PLAYER</th><th scope="col">SCORE</th></tr></thead><tbody></tbody></table>
      <p role="status"></p>`;
    screen.append(this.el);
    this.entry = this.el.querySelector('.initials-entry')!;
    this.input = this.el.querySelector('.arcade-initials')!;
    if (player !== 1) this.el.classList.add('without-focus');
    this.letters = Array.from(this.el.querySelectorAll<HTMLElement>('.initials-letters span'));
    this.score = this.el.querySelector('.current-score')!;
    this.rows = this.el.querySelector('tbody')!;
    this.table = this.el.querySelector('table')!;
    this.heading = this.el.querySelector('h2')!;
    this.placement = this.el.querySelector('.score-placement')!;
    this.status = this.el.querySelector('[role="status"]')!;
    this.timer = this.el.querySelector('.initials-timer')!;
    this.letters.forEach((letter, index) => {
      letter.addEventListener('click', () => {
        if (this.player === 1) this.input.focus();
        this.selectLetter(index);
      });
    });
    this.input.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || this.saving) return;
      if (/^[a-z]$/i.test(e.key)) {
        e.preventDefault();
        this.initials = this.initials.slice(0, this.letterIndex) + e.key.toUpperCase() + this.initials.slice(this.letterIndex + 1);
        this.selectLetter(Math.min(2, this.letterIndex + 1));
        return;
      }
      const key = ({ ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' } as const)[e.key as 'ArrowUp'];
      if (!key) return;
      e.preventDefault();
      this.press(key);
    });
  }

  /** A key on the initials screen; true when it was used. */
  press(key: EntryKey): boolean {
    if (this.game.mode !== 'highscore' || this.saving) return false;
    if (key === 'enter') {
      this.tick(performance.now());
      if (this.returnAt !== null) this.finish();
      else if (this.letterIndex < 2) this.selectLetter(this.letterIndex + 1);
      else void this.save();
    } else if (this.returnAt !== null) {
      return false;
    } else if (key === 'left' || key === 'right') {
      this.selectLetter((this.letterIndex + (key === 'right' ? 1 : 2)) % 3);
    } else {
      const letters = this.initials.split('');
      const current = letters[this.letterIndex].charCodeAt(0) - 65;
      letters[this.letterIndex] = String.fromCharCode(65 + (current + (key === 'up' ? 1 : 25)) % 26);
      this.initials = letters.join('');
      this.selectLetter(this.letterIndex);
    }
    return true;
  }

  private shownLongEnough(now: number): boolean {
    return this.returnAt !== null && now >= this.returnAt;
  }

  /** Still entering initials (or saving them). */
  get entering(): boolean {
    return this.active && this.returnAt === null;
  }

  /** In a duel the other player's higher score counts too, until it has been saved to the table. */
  place(score: number): number {
    const rival = this.partner;
    const pending = rival && ['celebrate', 'win', 'highscore'].includes(rival.game.mode) && !(rival.active && rival.returnAt !== null)
      && rival.game.s.score > score;
    return this.board.place(score) + (pending ? 1 : 0);
  }

  keyDown(e: KeyboardEvent): boolean {
    if (this.game.mode === 'scores') {
      e.preventDefault();
      this.leaveShowcase();
      return true;
    }
    if (this.game.mode !== 'highscore') return false;
    if (e.code === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      if (!e.repeat) this.press('enter');
    }
    return true;
  }

  private async save(): Promise<void> {
    if (this.returnAt !== null || this.saving) return;
    const visit = this.visit;
    this.saving = true;
    this.timer.textContent = '';
    this.status.textContent = this.board.runMode === 'global' ? 'LAGRER…' : '';
    let result: SubmitResult;
    try {
      result = await this.board.submit({ initials: this.initials.replace(/_/g, 'A'), score: this.game.s.score });
    } finally {
      this.saving = false;
    }
    if (visit !== this.visit) return;
    this.showTable(performance.now(), result.message, result.scores, result.rank);
  }

  private showTable(now: number, message: string, scores: Highscore[], rank: number | null = null): void {
    this.placement.hidden = true;
    this.render(scores, rank);
    this.entry.hidden = true;
    this.table.hidden = false;
    this.el.classList.remove('entering-score');
    this.heading.textContent = this.board.runMode === 'global' ? 'GLOBAL HIGHSCORES' : 'HIGHSCORES';
    if (this.player === 1) document.getElementById('game')?.focus();
    this.status.textContent = message;
    this.returnAt = now + 7000;
  }

  private selectLetter(index: number): void {
    this.letterIndex = index;
    if (this.initials[index] === '_') this.initials = this.initials.slice(0, index) + 'A' + this.initials.slice(index + 1);
    this.showLetters();
  }

  private showLetters(): void {
    this.letters.forEach((letter, index) => {
      letter.replaceChildren();
      const character = document.createElement('span');
      character.className = 'letter-character';
      character.textContent = this.initials[index];
      const blank = document.createElement('span');
      blank.className = 'letter-blank';
      blank.textContent = '_';
      letter.append(character, blank);
      letter.classList.toggle('active-letter', index === this.letterIndex);
    });
    this.input.setAttribute('aria-label', `Initialer ${this.initials}, bokstav ${this.letterIndex + 1} er valgt. Bruk piltastene eller skriv bokstaver.`);
  }

  private render(scores: Highscore[], rank: number | null = null): void {
    this.rows.replaceChildren();
    for (let index = 0; index < LIMIT; index++) {
      const entry = scores[index];
      const row = document.createElement('tr');
      if (entry && rank === index + 1) row.className = 'new-score';
      for (const value of [String(index + 1).padStart(2, '0'), entry?.initials ?? '---', entry ? String(entry.score).padStart(6, '0') : '------']) {
        const cell = document.createElement('td');
        cell.textContent = value;
        row.append(cell);
      }
      this.rows.append(row);
    }
  }

  /** Back to the intro once this entry and the partner's are both done. */
  private finish(): void {
    if (this.returnAt === null || this.partner?.entering) return;
    if (this.player !== 1) {
      this.partner?.finish();
      return;
    }
    this.visit++;
    this.game.intro();
    this.active = false;
    this.el.hidden = true;
    document.body.classList.remove('showing-highscores');
    document.getElementById('game')?.focus();
  }

  /** The intro's top-ten table: the selected one, refreshed from the server when it is global. */
  private showcase(now: number): void {
    const visit = this.visit;
    this.showcaseUntil = now + SCORES_SECONDS * 1000;
    this.el.classList.remove('entering-score');
    this.entry.hidden = true;
    this.placement.hidden = true;
    this.table.hidden = false;
    const global = this.board.mode === 'global';
    this.heading.textContent = global ? 'GLOBAL HIGHSCORES' : 'HIGHSCORES';
    const cached = this.board.tableScores();
    this.render(cached);
    this.status.textContent = global ? (cached.length ? '' : 'LASTER…') : this.board.loadError;
    if (!global) return;
    void this.board.loadTable().then((message) => {
      if (visit !== this.visit || this.game.mode !== 'scores') return;
      this.render(this.board.tableScores());
      this.status.textContent = message;
    });
  }

  private leaveShowcase(): void {
    this.visit++;
    this.showcaseUntil = null;
    this.game.intro();
    this.el.hidden = true;
    document.body.classList.remove('showing-highscores');
  }

  /** `titleIdle`: the intro is showing with nothing open over it, so it may cycle to the table. */
  tick(now: number, titleIdle = false): void {
    if (this.game.mode !== 'title' || !titleIdle) this.introSince = now;
    else if (now - this.introSince >= INTRO_SECONDS * 1000) this.game.showScores();
    if (this.game.mode === 'scores') {
      if (this.showcaseUntil === null) this.showcase(now);
      else if (now >= this.showcaseUntil) return this.leaveShowcase();
    } else if (this.showcaseUntil !== null) {
      this.visit++;
      this.showcaseUntil = null;
    }
    const active = this.game.mode === 'highscore';
    const visible = active || this.game.mode === 'scores';
    if (this.player === 1) document.body.classList.toggle('showing-highscores', visible);
    this.el.hidden = !visible;
    if (!active) {
      if (this.active) this.visit++;
      this.active = false;
      return;
    }
    if (!this.active) {
      this.active = true;
      this.returnAt = null;
      this.entryDeadline = now + INITIALS_SECONDS * 1000;
      this.initials = 'A__';
      this.letterIndex = 0;
      this.showLetters();
      this.entry.hidden = false;
      this.table.hidden = true;
      this.el.classList.add('entering-score');
      this.heading.textContent = 'SKRIV INITIALER';
      this.score.textContent = String(this.game.s.score).padStart(6, '0');
      const loadError = this.board.runMode === 'local' ? this.board.loadError : '';
      this.status.textContent = loadError;
      this.render(this.board.scores());
      if (this.player === 1) this.input.focus();
      this.selectLetter(0);
      const place = this.place(this.game.s.score);
      this.placement.textContent = `YOU PLACED #${place}`;
      this.placement.hidden = false;
      this.placement.classList.toggle('first-place', place === 1);
      const unavailable = this.board.unavailable();
      if (unavailable) this.showTable(now, unavailable, this.board.scores());
      else if (place > LIMIT) this.showTable(now, loadError, this.board.scores());
    }
    if (this.returnAt === null && !this.saving) {
      const left = Math.max(0, Math.ceil((this.entryDeadline - now) / 1000));
      const text = `TID ${String(left).padStart(2, '0')}`;
      if (this.timer.textContent !== text) this.timer.textContent = text;
      if (now >= this.entryDeadline) void this.save();
    }
    // in a duel, both tables get their full time on screen
    if (this.shownLongEnough(now) && (!this.partner?.active || this.partner.shownLongEnough(now))) this.finish();
  }
}
