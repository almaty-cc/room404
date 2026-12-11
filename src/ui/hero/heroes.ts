import { MANIFEST } from '../assets-manifest';
import { ROSTER } from '../progress/progress';

export type HeroId = keyof typeof MANIFEST.heroes;
export type Facing = 'up' | 'down' | 'left' | 'right';

/** Имена героев с артом (полный состав и условия открытия — progress/progress.ts ROSTER). */
export const HERO_NAMES: Record<HeroId, string> = { hero: 'Тимур', heroine: 'Ника' };
/** Герои по умолчанию: P0 — Тимур (синий), P1 — Ника (красный). Цвет закреплён за игроком, герой выбирается в «Персонажах». */
export const PLAYER_HERO: readonly [HeroId, HeroId] = ['hero', 'heroine'];
/** Название цвета игрока (подписи). */
export const PLAYER_COLOR_NAME: readonly [string, string] = ['Синий', 'Красный'];

export const isHeroId = (id: string): id is HeroId => id in MANIFEST.heroes;
/** Выбор из профиля → герои с артом (на случай повреждённых данных — герои по умолчанию). */
export const playerHeroes = (h: readonly [string, string]): [HeroId, HeroId] =>
  [isHeroId(h[0]) ? h[0] : PLAYER_HERO[0], isHeroId(h[1]) ? h[1] : PLAYER_HERO[1]];
export const heroName = (id: string) => ROSTER.find((x) => x.id === id)?.name ?? (isHeroId(id) ? HERO_NAMES[id] : id);

/** URL ассета из public/assets (относительный — работает при base './' на GitHub Pages). */
export const asset = (name: string) => `assets/${name}`;
export const heroImg = (id: HeroId, kind: string) => asset(`${id}-${kind}.webp`);

/** Все картинки героев — для предзагрузки перед показом экрана. */
export function preloadHeroes() {
  for (const id of Object.keys(MANIFEST.heroes) as HeroId[]) for (const k of ['front', 'side', 'walk', 'win', 'lose', 'top', 'avatar']) {
    const i = new Image(); i.decoding = 'async'; i.src = heroImg(id, k);
  }
}

/** Имя игрока для статуса хода: «Ход: Тимур». */
export const playerName = (p: 0 | 1, heroes: readonly [string, string] = PLAYER_HERO) => heroName(heroes[p]);
