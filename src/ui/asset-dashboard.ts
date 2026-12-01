import { ASSET_KINDS, ASSET_STATS, BOSS_STATS, MONSTER_KINDS, MONSTER_STATS, STAT_LIMITS, applyAssetStatsDocument, assetGroup, loadDefaultAssetStats, loadDefaultBossStats, loadDefaultMonsterStats, parseAssetStatsDocument, statsDocument, type AssetGroup, type AssetStats, type MonsterKind } from '../asset-stats';
import { TYPES, type EnemyKind } from '../schedule';
import monsterMetadata from '../../assets/sprites/kaos-monsters.json';
import monstersUrl from '../../assets/sprites/kaos-monsters.png';
import bossUrl from '../../assets/sprites/kaostrikken.png';

const STORAGE_KEY = 'oslostil-asset-stats-v1';
const fields: Record<AssetGroup, [keyof AssetStats, string][]> = {
  'Enemies & hazards': [['speed', 'Walking speed (px/s)'], ['points', 'Kill points'], ['damage', 'Contact damage (HP)']],
  'Pickable assets': [['points', 'Points'], ['healing', 'Healing (HP)'], ['ammo', 'Ammo'], ['powerSeconds', 'Triple throw (s)']],
  'Stationary assets': [['speed', 'Own speed (px/s)'], ['points', 'Contact points (once)'], ['damage', 'Contact damage (HP)']],
};

export class AssetDashboard {
  readonly element = document.createElement('section');
  readonly actions = document.createElement('div');
  private readonly status = document.createElement('output');
  private readonly inputs: { input: HTMLInputElement; kind: typeof ASSET_KINDS[number]; field: keyof AssetStats }[] = [];
  private readonly monsterInputs: { input: HTMLInputElement; kind: MonsterKind }[] = [];
  private readonly bossInput = document.createElement('input');
  private readonly names = new Map<EnemyKind, HTMLElement>();
  private readonly rows = new Map<EnemyKind, HTMLElement>();
  private readonly tables = new Map<AssetGroup, HTMLElement>();
  private readonly monsterRows = new Map<MonsterKind, HTMLElement>();
  private readonly monsterNames = new Map<MonsterKind, HTMLElement>();
  private readonly monsterTable = document.createElement('table');
  private readonly previews: { preview: HTMLElement; tool: HTMLElement; name: HTMLElement }[] = [];

  setPreviews(tools: ReadonlyMap<EnemyKind, HTMLElement>): void {
    for (const [kind, tool] of tools) {
      const preview = tool.querySelector<HTMLElement>('canvas, img');
      const name = this.names.get(kind);
      if (preview && name) this.previews.push({ preview, tool, name });
    }
  }

  setVisible(visible: boolean): void {
    this.refreshVisibility();
    this.element.hidden = !visible;
    this.actions.hidden = !visible;
    // Share the original nodes so image-load callbacks keep both views up to date.
    for (const { preview, tool, name } of this.previews) (visible ? name : tool).prepend(preview);
  }

  constructor() {
    this.element.className = 'asset-dashboard';
    this.element.hidden = true;
    this.element.setAttribute('aria-label', 'Asset dashboard');
    const actions = this.actions;
    actions.className = 'editor-action-group';
    actions.hidden = true;
    actions.setAttribute('role', 'group');
    actions.setAttribute('aria-label', 'Asset dashboard actions');
    const button = (label: string, action: () => void) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = label;
      b.addEventListener('click', action);
      actions.append(b);
    };
    button('Download', () => this.download());
    const file = document.createElement('input');
    file.type = 'file'; file.accept = '.json,application/json'; file.hidden = true;
    file.setAttribute('aria-label', 'Import asset stats JSON');
    button('Import', () => file.click());
    file.addEventListener('change', () => {
      const selected = file.files?.[0];
      file.value = '';
      if (selected) void this.import(selected);
    });
    button('Use default', () => {
      if (!confirm('Discard the browser asset stats draft and use bundled defaults?')) return;
      try {
        const defaults = loadDefaultAssetStats();
        const monsterDefaults = loadDefaultMonsterStats();
        const bossDefaults = loadDefaultBossStats();
        localStorage.removeItem(STORAGE_KEY);
        applyAssetStatsDocument({ assets: defaults, monsters: monsterDefaults, boss: bossDefaults });
        this.refresh();
        this.status.textContent = 'Using bundled default asset stats';
      } catch (error) { this.error('Could not restore default asset stats. Current values are unchanged.', error); }
    });
    this.status.className = 'editor-status';
    this.status.setAttribute('role', 'status');
    actions.append(file);
    const help = document.createElement('p');
    help.textContent = 'Changes apply immediately to every instance and save in this browser. Own speed is added to world scrolling; speed changes also affect manually placed items. Ghost speed controls the pursuit limit and drift adjustment. Kill points keep combo bonuses; friend assists give a reduced award. Health pickup points apply only at full health; neon hearts collected on a beat still heal fully. Stationary contact points are awarded once per item (scales on landing). Monster kill points keep combo bonuses. Boss kill points are awarded once without a combo bonus, separately from per-hit rewards and the end-of-song bonus. Download and replace src/asset-stats.json to publish defaults. Level and asset stats drafts are independent.';
    this.element.append(this.status, help);
    for (const [group, columns] of Object.entries(fields) as [AssetGroup, [keyof AssetStats, string][]][]) {
      const table = document.createElement('table');
      this.tables.set(group, table);
      const caption = document.createElement('caption');
      caption.textContent = group;
      const head = document.createElement('thead'), tr = document.createElement('tr');
      for (const label of ['Asset', ...columns.map(([, label]) => label)]) {
        const th = document.createElement('th');
        th.scope = 'col'; th.textContent = label; tr.append(th);
      }
      head.append(tr);
      const body = document.createElement('tbody');
      for (const kind of ASSET_KINDS.filter(kind => assetGroup(kind) === group)) {
        const row = document.createElement('tr'), name = document.createElement('th');
        this.rows.set(kind, row);
        name.scope = 'row';
        const label = document.createElement('span');
        label.className = 'asset-name';
        const text = document.createElement('span');
        text.textContent = kind.replaceAll('_', ' ');
        label.append(text);
        name.append(label);
        this.names.set(kind, label);
        row.append(name);
        for (const [field, label] of columns) {
          const cell = document.createElement('td'), input = document.createElement('input');
          input.type = 'number'; input.min = '0'; input.max = String(STAT_LIMITS[field]);
          input.step = field === 'points' || field === 'ammo' ? '1' : 'any';
          input.value = String(ASSET_STATS[kind][field]);
          input.setAttribute('aria-label', `${kind.replaceAll('_', ' ')}: ${label}`);
          if (group === 'Enemies & hazards' && field === 'points' && TYPES[kind].solid) {
            input.disabled = true;
            input.title = 'Indestructible hazards do not award kill points.';
          }
          input.addEventListener('input', () => {
            if (!input.validity.valid || !Number.isFinite(input.valueAsNumber)) {
              this.status.textContent = `Invalid ${label}. Enter a value from 0 to ${STAT_LIMITS[field]}; current gameplay value is unchanged.`;
              return;
            }
            ASSET_STATS[kind][field] = input.valueAsNumber;
            this.save();
          });
          this.inputs.push({ input, kind, field });
          cell.append(input); row.append(cell);
        }
        body.append(row);
      }
      table.append(caption, head, body);
      this.element.append(table);
    }
    this.monsterTable.className = 'asset-monster-table';
    const monsterCaption = document.createElement('caption');
    monsterCaption.textContent = 'Monsters and boss';
    const monsterHead = document.createElement('thead'), monsterHeader = document.createElement('tr');
    for (const label of ['Asset', 'Kill points']) {
      const th = document.createElement('th');
      th.scope = 'col'; th.textContent = label; monsterHeader.append(th);
    }
    monsterHead.append(monsterHeader);
    const monsterBody = document.createElement('tbody');
    for (const kind of MONSTER_KINDS) {
      const row = document.createElement('tr'), name = document.createElement('th');
      this.monsterRows.set(kind, row);
      name.scope = 'row';
      const label = document.createElement('span'), preview = document.createElement('span');
      label.className = 'asset-name';
      preview.className = 'asset-monster-preview';
      preview.setAttribute('aria-hidden', 'true');
      const metadata = monsterMetadata.monsters[kind];
      preview.setAttribute('style', `background-image:url("${monstersUrl}");background-position:center -${metadata.row * 40}px`);
      const text = document.createElement('span');
      text.textContent = metadata.label;
      label.append(preview, text);
      name.append(label);
      this.monsterNames.set(kind, label);
      row.append(name);
      const cell = document.createElement('td'), input = document.createElement('input');
      input.type = 'number'; input.min = '0'; input.max = String(STAT_LIMITS.points); input.step = '1';
      input.value = String(MONSTER_STATS[kind].points);
      input.setAttribute('aria-label', `${metadata.label}: Kill points`);
      input.addEventListener('input', () => {
        if (!input.validity.valid || !Number.isInteger(input.valueAsNumber)
          || input.valueAsNumber < 0 || input.valueAsNumber > STAT_LIMITS.points) {
          this.status.textContent = `Invalid kill points. Enter a whole number from 0 to ${STAT_LIMITS.points}; current gameplay value is unchanged.`;
          return;
        }
        MONSTER_STATS[kind].points = input.valueAsNumber;
        this.save();
      });
      this.monsterInputs.push({ input, kind });
      cell.append(input); row.append(cell);
      monsterBody.append(row);
    }
    const bossRow = document.createElement('tr'), bossName = document.createElement('th');
    bossName.scope = 'row';
    const bossLabel = document.createElement('span'), bossPreview = document.createElement('span'), bossText = document.createElement('span');
    bossLabel.className = 'asset-name';
    bossPreview.className = 'asset-boss-preview';
    bossPreview.setAttribute('aria-hidden', 'true');
    bossPreview.setAttribute('style', `background-image:url("${bossUrl}")`);
    bossText.textContent = 'Kaos-trikken';
    bossLabel.append(bossPreview, bossText); bossName.append(bossLabel); bossRow.append(bossName);
    const bossCell = document.createElement('td'), bossInput = this.bossInput;
    bossInput.type = 'number'; bossInput.min = '0'; bossInput.max = String(STAT_LIMITS.points); bossInput.step = '1';
    bossInput.value = String(BOSS_STATS.points);
    bossInput.setAttribute('aria-label', 'Kaos-trikken: Kill points');
    bossInput.addEventListener('input', () => {
      if (!bossInput.validity.valid || !Number.isInteger(bossInput.valueAsNumber)
        || bossInput.valueAsNumber < 0 || bossInput.valueAsNumber > STAT_LIMITS.points) {
        this.status.textContent = `Invalid kill points. Enter a whole number from 0 to ${STAT_LIMITS.points}; current gameplay value is unchanged.`;
        return;
      }
      BOSS_STATS.points = bossInput.valueAsNumber;
      this.save();
    });
    bossCell.append(bossInput); bossRow.append(bossCell); monsterBody.append(bossRow);
    this.monsterTable.append(monsterCaption, monsterHead, monsterBody);
    this.element.append(this.monsterTable);
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved !== null) {
        applyAssetStatsDocument(parseAssetStatsDocument(JSON.parse(saved)));
        this.refresh();
        this.status.textContent = 'Saved asset stats loaded';
      }
    } catch (error) { this.error('Could not load saved asset stats. Bundled defaults are in use.', error); }
    this.refreshVisibility();
  }

  private refreshVisibility(): void {
    for (const [kind, row] of this.rows) {
      const stats = ASSET_STATS[kind];
      row.hidden = stats.damage === 0 && stats.points === 0 && stats.healing === 0
        && stats.ammo === 0 && stats.powerSeconds === 0;
    }
    for (const [group, table] of this.tables) {
      table.hidden = !ASSET_KINDS.some(kind => assetGroup(kind) === group && !this.rows.get(kind)!.hidden);
    }
  }

  private refresh(): void {
    for (const { input, kind, field } of this.inputs) input.value = String(ASSET_STATS[kind][field]);
    for (const { input, kind } of this.monsterInputs) input.value = String(MONSTER_STATS[kind].points);
    this.bossInput.value = String(BOSS_STATS.points);
    this.refreshVisibility();
  }

  private error(message: string, error: unknown): void {
    console.error(message, error);
    this.status.textContent = message;
  }

  private save(): void {
    this.refreshVisibility();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(statsDocument(ASSET_STATS, MONSTER_STATS)));
      this.status.textContent = 'Applied immediately and saved in this browser';
    } catch (error) { this.error('Applied immediately, but saving failed. Download asset stats to keep these changes.', error); }
  }

  private download(): void {
    const url = URL.createObjectURL(new Blob([JSON.stringify(statsDocument(ASSET_STATS, MONSTER_STATS), null, 2) + '\n'], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url; link.download = 'asset-stats.json';
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.status.textContent = 'Download requested: asset-stats.json';
  }

  private async import(file: File): Promise<void> {
    try {
      const table = parseAssetStatsDocument(JSON.parse(await file.text()));
      if (!confirm(`Replace current asset stats with ${file.name}?`)) return;
      applyAssetStatsDocument(table);
      this.refresh();
      this.save();
    } catch (error) { this.error(`Import failed. Current asset stats are unchanged. ${error instanceof Error ? error.message : 'Unreadable file.'}`, error); }
  }
}
