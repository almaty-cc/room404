import { useEffect, useRef } from 'react';
import type { Player } from '../../engine';
import { MANIFEST } from '../assets-manifest';
import { heroImg, type Facing, type HeroId } from './heroes';
import './hero.css';

export type HeroPose = 'idle' | 'walk' | 'win' | 'lose';
export type HeroView = 'front' | 'back' | 'side';

interface SpriteProps {
  id: HeroId;
  pose?: HeroPose;
  view?: HeroView;
  flip?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Персонаж из PNG пользователя. Высота задаётся родителем (height), ширина — по пропорции кадра.
 * walk — полоса из 8 кадров (вид сбоку), CSS steps(8) ~0.8 с; idle — лёгкое «дыхание» transform.
 */
export function HeroSprite({ id, pose = 'idle', view = 'front', flip, className = '', style }: SpriteProps) {
  const m = MANIFEST.heroes[id];
  if (pose === 'walk') {
    return (
      <span className={`hs hs-walk${flip ? ' flip' : ''} ${className}`} style={{ aspectRatio: `${m.walk.w} / ${m.walk.h}`, ...style }} data-hero={id}>
        <img className="hs-strip" src={heroImg(id, 'walk')} alt="" draggable={false} />
      </span>
    );
  }
  const kind = pose === 'win' ? 'win' : pose === 'lose' ? 'lose' : view;
  return (
    <span className={`hs hs-${pose}${flip ? ' flip' : ''} ${className}`} style={{ aspectRatio: `${m.pose.w} / ${m.pose.h}`, ...style }} data-hero={id}>
      <img className="hs-img" src={heroImg(id, kind)} alt="" draggable={false} />
    </span>
  );
}

const ANGLE: Record<Facing, number> = { right: 0, down: 90, left: 180, up: -90 }; // исходник 09-walk-top смотрит вправо

/** Фишка на поле: вид сверху (09-walk-top), кольцо цвета игрока, поворот по направлению кратчайшим путём. */
export function HeroToken({ id, player, facing, walking }: { id: HeroId; player: Player; facing: Facing; walking?: boolean }) {
  const ang = useRef(ANGLE[facing]);
  // накопленный угол: поворот всегда ≤ 180°
  const target = ANGLE[facing];
  let d = ((target - ang.current) % 360 + 540) % 360 - 180;
  if (d === -180) d = 180;
  const next = ang.current + d;
  useEffect(() => { ang.current = next; }, [next]);
  return (
    <span className={`ht p${player}${walking ? ' walking' : ''}`} data-hero={id}>
      <i className="ht-ring" aria-hidden />
      <span className="ht-body" style={{ rotate: `${next}deg` }}>
        <img className="ht-strip" src={heroImg(id, 'top')} alt="" draggable={false} />
      </span>
    </span>
  );
}

/** Аватар 07 в круге цвета игрока. */
export function HeroAvatar({ id, player, className = '' }: { id: HeroId; player: Player; className?: string }) {
  return (
    <span className={`hav p${player} ${className}`}>
      <img src={heroImg(id, 'avatar')} alt="" draggable={false} />
    </span>
  );
}
