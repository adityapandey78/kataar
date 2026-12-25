import {
  Container,
  Graphics,
  Particle,
  ParticleContainer,
  Rectangle,
  Text,
  Texture,
  WebGLRenderer,
} from 'pixi.js';
import { STAGE_SHAPE } from '@kataar/shared';
import { type Camera, toScreen, type View } from '@/common/helpers/camera';
import {
  type Box,
  type PlacedSection,
  SEAT_DRAWING,
  seatPosition,
} from '@/common/helpers/seat-geometry';
import type { Stage } from '@/common/types/event';
import { SEAT_STATE, type SeatState } from '@/modules/event/constants/seats';

// Draws the venue with PixiJS. Knows nothing of React, gestures or data: it is given a camera and each seat's state.
// Moving the camera changes a few numbers and no seat data, which is why 50,000 seats move as easily as 50.

/** How a section is shown: its name, and the colour of its free seats. */
export interface SectionLook {
  text: string;
  colour: string;
}

export interface VenueMapScene {
  canvas: HTMLCanvasElement;
  resize(view: View): void;
  setSeats(stateOf: (index: number) => SeatState): void;
  draw(camera: Camera): void;
  destroy(): void;
}

const INK = '#f8f3ea';
const WHITE = 0xffffff;
const RANI = '#ff3d7f';
const PLATE = 0x1c1920;
const PLATE_EDGE = 0x3a343f;
const CANVAS = 0x0a090b;

/** Side of one picture in the sprite sheet, including the empty edge that keeps neighbours from bleeding in when small. */
const CELL = 64;
const EDGE = 8;
/** How much of a seat's space its square fills. */
const SEAT_SIZE = 0.82;
/** From this size on, seats are clear enough to read without the section names over them. */
const NAMES_UNTIL = 14;

const PICTURES: Record<SeatState, (draw: CanvasRenderingContext2D, size: number) => void> = {
  [SEAT_STATE.FREE](draw, size) {
    // White and grey, to be tinted with the colour of the seat's price
    fillRounded(draw, size, '#9a9a9a');
    draw.translate(0, -size * 0.09);
    fillRounded(draw, size, '#ffffff');
  },
  [SEAT_STATE.TAKEN](draw, size) {
    draw.strokeStyle = '#7b7380';
    draw.lineWidth = size * 0.11;
    draw.lineCap = 'round';
    draw.beginPath();
    for (const slope of [1, -1]) {
      draw.moveTo(size * 0.34, size * (0.5 - 0.16 * slope));
      draw.lineTo(size * 0.66, size * (0.5 + 0.16 * slope));
    }
    draw.stroke();
  },
  [SEAT_STATE.YOURS](draw, size) {
    fillRounded(draw, size, RANI);
    draw.strokeStyle = '#1a0009';
    draw.fillStyle = '#1a0009';
    draw.translate(size * 0.17, size * 0.2);
    draw.scale((size * 0.66) / 20, (size * 0.66) / 20);
    draw.lineWidth = 2.5;
    draw.stroke(new Path2D(SEAT_DRAWING.strokes));
    draw.fill(new Path2D(SEAT_DRAWING.solid));
  },
};
const STATES = Object.keys(PICTURES) as SeatState[];

const fillRounded = (draw: CanvasRenderingContext2D, size: number, colour: string) => {
  draw.fillStyle = colour;
  draw.beginPath();
  draw.roundRect(0, size * 0.09, size, size * 0.91, size * 0.2);
  draw.fill();
};

/** One picture per state on a single sheet, so a whole section is one draw. */
const seatTextures = (): Record<SeatState, Texture> => {
  const sheet = document.createElement('canvas');
  sheet.width = CELL * STATES.length;
  sheet.height = CELL;
  const draw = sheet.getContext('2d')!;
  STATES.forEach((state, i) => {
    draw.save();
    draw.translate(i * CELL + EDGE, EDGE);
    PICTURES[state](draw, CELL - EDGE * 2);
    draw.restore();
  });
  const { source } = Texture.from(sheet);
  source.autoGenerateMipmaps = true; // a whole stadium shows seats at 2 pixels; without this they flicker while moving
  const cut = (state: SeatState) =>
    new Texture({ source, frame: new Rectangle(STATES.indexOf(state) * CELL, 0, CELL, CELL) });
  return {
    [SEAT_STATE.FREE]: cut(SEAT_STATE.FREE),
    [SEAT_STATE.TAKEN]: cut(SEAT_STATE.TAKEN),
    [SEAT_STATE.YOURS]: cut(SEAT_STATE.YOURS),
  };
};

export const createVenueMapScene = async (
  sections: PlacedSection[],
  stage: Stage | null,
  looks: Record<string, SectionLook>,
  fontFamily: string,
): Promise<VenueMapScene> => {
  const renderer = new WebGLRenderer();
  await renderer.init({
    width: 1,
    height: 1,
    backgroundAlpha: 0,
    antialias: true,
    autoDensity: true,
    resolution: Math.min(window.devicePixelRatio, 2),
  });

  const textures = seatTextures();
  const root = new Container();
  const world = new Container();
  const names = new Container();
  root.addChild(world, names);
  world.addChild(platesOf(sections, stage));

  const blocks = sections
    .filter(({ rows }) => rows.length > 0)
    .map((section) => {
      const particles = seatsOf(section, textures.taken);
      const seats = new ParticleContainer({
        texture: textures.free,
        particles,
        dynamicProperties: { position: false },
      });
      seats.update(); // PixiJS does not upload particles given to the constructor by itself
      world.addChild(seats);
      return {
        section,
        particles,
        seats,
        colour: looks[section.id]?.colour ?? INK,
        states: particles.map((): SeatState => SEAT_STATE.TAKEN),
      };
    });

  const named = [
    ...(stage
      ? [
          {
            at: stage,
            box: { left: 0, top: 0, right: stage.width, bottom: stage.depth },
            always: true,
            tag: tagWith(stage.label, fontFamily, false),
          },
        ]
      : []),
    ...sections.map((section) => ({
      at: section.centre,
      box: section.box,
      always: section.rows.length === 0,
      tag: tagWith(looks[section.id]?.text ?? '', fontFamily, true),
    })),
  ];
  const tags = named.map((name) => ({ ...name, width: name.tag.width, height: name.tag.height }));
  names.addChild(...tags.map(({ tag }) => tag));

  let view: View = { width: 1, height: 1 };
  return {
    canvas: renderer.canvas,
    resize(next) {
      view = next;
      renderer.resize(next.width, next.height);
    },
    setSeats(stateOf) {
      for (const { section, particles, seats, states, colour } of blocks) {
        let changed = false;
        let at = 0;
        for (const { firstIndex, seats: count } of section.rows) {
          for (let index = firstIndex; index < firstIndex + count; index++, at++) {
            const state = stateOf(index);
            if (states[at] === state) {
              continue;
            }
            states[at] = state;
            const particle = particles[at]!;
            particle.texture = textures[state];
            particle.tint = state === SEAT_STATE.FREE ? colour : WHITE;
            changed = true;
          }
        }
        if (changed) {
          seats.update();
        } // sends this section alone to the graphics card again
      }
    },
    draw(camera) {
      world.scale.set(camera.scale);
      world.position.set(
        view.width / 2 - camera.x * camera.scale,
        view.height / 2 - camera.y * camera.scale,
      );
      const halfWidth = view.width / 2 / camera.scale;
      const halfHeight = view.height / 2 / camera.scale;
      for (const {
        section: { box },
        seats,
      } of blocks) {
        seats.visible =
          box.right > camera.x - halfWidth &&
          box.left < camera.x + halfWidth &&
          box.bottom > camera.y - halfHeight &&
          box.top < camera.y + halfHeight;
      }
      const shown: Box[] = [];
      for (const { at, box, always, width, height, tag } of tags) {
        const { x, y } = toScreen(camera, view, at);
        tag.position.set(Math.round(x), Math.round(y));
        const area = {
          left: x - width / 2,
          right: x + width / 2,
          top: y - height / 2,
          bottom: y + height / 2,
        };
        const fits =
          (box.right - box.left) * camera.scale > width * 0.9 &&
          (box.bottom - box.top) * camera.scale > height * 0.7;
        tag.visible =
          (always || camera.scale < NAMES_UNTIL) &&
          fits &&
          !shown.some((other) => overlap(area, other));
        if (tag.visible) {
          shown.push(area);
        }
      }
      renderer.render(root);
    },
    destroy() {
      root.destroy({ children: true });
      textures.free.destroy(true);
      renderer.destroy();
    },
  };
};

const overlap = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

const platesOf = (sections: PlacedSection[], stage: Stage | null): Graphics => {
  const plates = new Graphics();
  for (const { outline } of sections) {
    plates.poly(outline).fill(PLATE).stroke({ pixelLine: true, color: PLATE_EDGE });
  }
  if (!stage) {
    return plates;
  }
  const { x, y, width, depth } = stage;
  if (stage.shape === STAGE_SHAPE.ELLIPSE) {
    plates.ellipse(x, y, width / 2, depth / 2);
  } else {
    plates.roundRect(x - width / 2, y - depth / 2, width, depth, Math.min(width, depth) * 0.08);
  }
  return plates.fill(0x2b2630).stroke({ pixelLine: true, color: 0x6b6270 });
};

const seatsOf = ({ rows, placement }: PlacedSection, texture: Texture): Particle[] => {
  const scale = SEAT_SIZE / (CELL - EDGE * 2);
  return rows.flatMap((row, r) =>
    Array.from(
      { length: row.seats },
      (_, seat) =>
        new Particle({
          texture,
          ...seatPosition(placement, rows, r, seat),
          anchorX: 0.5,
          anchorY: 0.5,
          scaleX: scale,
          scaleY: scale,
        }),
    ),
  );
};

/** A name that stays the same size on screen however far the map is zoomed. */
const tagWith = (text: string, fontFamily: string, plate: boolean): Container => {
  const tag = new Container();
  const words = new Text({
    text,
    resolution: Math.min(window.devicePixelRatio, 2),
    style: {
      fontFamily,
      fontSize: 13,
      fontWeight: '700',
      lineHeight: 16,
      align: 'center',
      fill: INK,
    },
  });
  words.anchor.set(0.5);
  if (plate) {
    const back = new Graphics().roundRect(
      -words.width / 2 - 7,
      -words.height / 2 - 4,
      words.width + 14,
      words.height + 8,
      6,
    );
    back.fill(CANVAS);
    back.alpha = 0.86;
    tag.addChild(back);
  }
  tag.addChild(words);
  return tag;
};
