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
import { toScreen } from '@/common/helpers/camera';
import { SEAT_DRAWING, seatPosition } from '@/common/helpers/seat-geometry';
import type { Stage } from '@/common/types/event';
import type { Box, Camera, PlacedSection, View } from '@/common/types/helpers';
import { SEAT_STATE, type SeatState } from '@/modules/event/constants/seats';
import type { SectionLook, VenueMapScene } from '@/modules/event/types/helpers';

const INK = '#f8f3ea';
const WHITE = 0xffffff;
const RANI = '#ff3d7f';
const PLATE = 0x1c1920;
const PLATE_EDGE = 0x3a343f;
const CANVAS = 0x0a090b;

const CELL = 64;
const EDGE = 8;
const SEAT_SIZE = 0.82;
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
const createSeatTextures = (): Record<SeatState, Texture> => {
  const sheet = document.createElement('canvas');
  sheet.width = CELL * STATES.length;
  sheet.height = CELL;
  const draw = sheet.getContext('2d')!;
  STATES.forEach((state, position) => {
    draw.save();
    draw.translate(position * CELL + EDGE, EDGE);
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

  const textures = createSeatTextures();
  const root = new Container();
  const world = new Container();
  const labelLayer = new Container();
  root.addChild(world, labelLayer);
  world.addChild(createPlates(sections, stage));
  const blocks = sections
    .filter(({ rows }) => rows.length > 0)
    .map((section) => createBlock(section, looks[section.id]?.colour ?? INK, textures));
  if (blocks.length > 0) {
    world.addChild(...blocks.map(({ container }) => container));
  }
  const labels = createLabels(sections, stage, looks, fontFamily);
  labelLayer.addChild(...labels.map(({ tag }) => tag));

  let view: View = { width: 1, height: 1 };
  return {
    canvas: renderer.canvas,
    resize(next) {
      view = next;
      renderer.resize(next.width, next.height);
    },
    setSeats(stateOf) {
      for (const block of blocks) {
        updateBlock(block, stateOf, textures);
      }
    },
    draw(camera) {
      world.scale.set(camera.scale);
      world.position.set(
        view.width / 2 - camera.x * camera.scale,
        view.height / 2 - camera.y * camera.scale,
      );
      showBlocksInView(blocks, camera, view);
      placeLabels(labels, camera, view);
      renderer.render(root);
    },
    destroy() {
      root.destroy({ children: true });
      textures.free.destroy(true);
      renderer.destroy();
    },
  };
};

const createBlock = (
  section: PlacedSection,
  colour: string,
  textures: Record<SeatState, Texture>,
) => {
  const particles = createSeatParticles(section, textures.taken);
  const container = new ParticleContainer({
    texture: textures.free,
    particles,
    dynamicProperties: { position: false },
  });
  container.update(); // PixiJS does not upload particles given to the constructor by itself
  return {
    section,
    particles,
    container,
    colour,
    states: particles.map((): SeatState => SEAT_STATE.TAKEN),
  };
};

const updateBlock = (
  { section, particles, container, states, colour }: ReturnType<typeof createBlock>,
  stateOf: (index: number) => SeatState,
  textures: Record<SeatState, Texture>,
) => {
  let hasChanged = false;
  let position = 0;
  for (const { firstIndex, seats: count } of section.rows) {
    for (let index = firstIndex; index < firstIndex + count; index++, position++) {
      const state = stateOf(index);
      if (states[position] === state) {
        continue;
      }
      states[position] = state;
      const particle = particles[position]!;
      particle.texture = textures[state];
      particle.tint = state === SEAT_STATE.FREE ? colour : WHITE;
      hasChanged = true;
    }
  }
  if (hasChanged) {
    container.update(); // sends this section alone to the graphics card again
  }
};

const showBlocksInView = (blocks: ReturnType<typeof createBlock>[], camera: Camera, view: View) => {
  const halfWidth = view.width / 2 / camera.scale;
  const halfHeight = view.height / 2 / camera.scale;
  for (const {
    section: { box },
    container,
  } of blocks) {
    container.visible =
      box.right > camera.x - halfWidth &&
      box.left < camera.x + halfWidth &&
      box.bottom > camera.y - halfHeight &&
      box.top < camera.y + halfHeight;
  }
};

const createLabels = (
  sections: PlacedSection[],
  stage: Stage | null,
  looks: Record<string, SectionLook>,
  fontFamily: string,
) => {
  const stageLabel = stage && {
    centre: stage,
    box: { left: 0, top: 0, right: stage.width, bottom: stage.depth },
    showsWhenClose: true,
    tag: createTag(stage.label, fontFamily, false),
  };
  const sectionLabels = sections.map((section) => ({
    centre: section.centre,
    box: section.box,
    showsWhenClose: section.rows.length === 0,
    tag: createTag(looks[section.id]?.text ?? '', fontFamily, true),
  }));
  return [...(stageLabel ? [stageLabel] : []), ...sectionLabels].map((label) => ({
    ...label,
    width: label.tag.width,
    height: label.tag.height,
  }));
};

const placeLabels = (labels: ReturnType<typeof createLabels>, camera: Camera, view: View) => {
  const shownAreas: Box[] = [];
  for (const { centre, box, showsWhenClose, width, height, tag } of labels) {
    const { x, y } = toScreen(camera, view, centre);
    tag.position.set(Math.round(x), Math.round(y));
    const area = {
      left: x - width / 2,
      right: x + width / 2,
      top: y - height / 2,
      bottom: y + height / 2,
    };
    const hasRoom =
      (box.right - box.left) * camera.scale > width * 0.9 &&
      (box.bottom - box.top) * camera.scale > height * 0.7;
    tag.visible =
      (showsWhenClose || camera.scale < NAMES_UNTIL) &&
      hasRoom &&
      !shownAreas.some((other) => isOverlapping(area, other));
    if (tag.visible) {
      shownAreas.push(area);
    }
  }
};

const isOverlapping = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

const createPlates = (sections: PlacedSection[], stage: Stage | null): Graphics => {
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

const createSeatParticles = ({ rows, placement }: PlacedSection, texture: Texture): Particle[] => {
  const scale = SEAT_SIZE / (CELL - EDGE * 2);
  return rows.flatMap((row, rowIndex) =>
    Array.from(
      { length: row.seats },
      (_, seat) =>
        new Particle({
          texture,
          ...seatPosition(placement, rows, rowIndex, seat),
          anchorX: 0.5,
          anchorY: 0.5,
          scaleX: scale,
          scaleY: scale,
        }),
    ),
  );
};

const createTag = (text: string, fontFamily: string, hasPlate: boolean): Container => {
  const tag = new Container();
  const label = new Text({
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
  label.anchor.set(0.5);
  if (hasPlate) {
    const background = new Graphics().roundRect(
      -label.width / 2 - 7,
      -label.height / 2 - 4,
      label.width + 14,
      label.height + 8,
      6,
    );
    background.fill(CANVAS);
    background.alpha = 0.86;
    tag.addChild(background);
  }
  tag.addChild(label);
  return tag;
};
