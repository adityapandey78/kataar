'use client';
import { ZoomButtons } from '@/common/components/zoom-buttons';
import { sectionCentre } from '@/common/helpers/seat-geometry';
import {
  MapNames,
  SectionPlate,
  StagePlate,
  TurnHandle,
} from '@/modules/shows/components/map-parts';
import { getDrawingBox, STAGE } from '@/modules/shows/helpers/venue-map';
import { useDrawingCamera } from '@/modules/shows/hooks/use-drawing-camera';
import { useDrawingGestures } from '@/modules/shows/hooks/use-drawing-gestures';
import type { MapCanvasProps } from '@/modules/shows/types/components';
import '@/modules/shows/venue-map.css';

export const MAP_BOX =
  'relative aspect-square overflow-hidden rounded-xl bg-[#0d0b0f] shadow-[inset_0_0_0_1px_var(--color-line)] lg:aspect-auto lg:h-[min(72svh,44rem)]';

const BUTTON_ZOOM = 1.8;

/** What is done here with a pointer can also be done with the fields beside it. */
export const MapCanvas = ({ sections, drawing, settledDrawing, editing }: MapCanvasProps) => {
  const chosenPart = editing?.chosenPart ?? null;
  const chosenSection = sections.find(({ id }) => id === chosenPart);
  const chosenPlacement = chosenSection && drawing.placements[chosenSection.id];
  const middleOfChosen = chosenPlacement
    ? sectionCentre(chosenSection.rows, chosenPlacement)
    : drawing.stage;

  const { hostRef, view, camera, frame, isZoomedIn, moveCamera, zoomBy } = useDrawingCamera(
    getDrawingBox(settledDrawing, sections),
  );
  const { isTurning, handlers } = useDrawingGestures({
    drawing,
    settledDrawing,
    editing,
    chosenSection,
    chosenPlacement,
    camera,
    view,
    isZoomedIn,
    onCameraMove: moveCamera,
  });

  const { stage } = drawing;
  const isDragging = drawing !== settledDrawing;
  const isInLineWithStage =
    stage &&
    chosenPart !== STAGE &&
    isDragging &&
    middleOfChosen &&
    Math.abs(middleOfChosen.x - stage.x) < 0.01;
  return (
    <div ref={hostRef} className={MAP_BOX}>
      {view && camera && (
        // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- its role depends on whether it can be edited
        <svg
          width={view.width}
          height={view.height}
          role={editing ? 'application' : 'img'}
          aria-label={editing ? 'Map. The arrow keys move the chosen part.' : 'Map of the venue'}
          tabIndex={editing ? 0 : undefined}
          data-editable={editing ? true : undefined}
          data-close={isZoomedIn ? true : undefined}
          className="map-canvas absolute inset-0 rounded-xl"
          {...handlers}
        >
          <g
            transform={`translate(${view.width / 2 - camera.x * camera.scale} ${view.height / 2 - camera.y * camera.scale}) scale(${camera.scale})`}
          >
            {stage && <StagePlate stage={stage} isChosen={chosenPart === STAGE} />}
            {sections.map((section) => {
              const placement = drawing.placements[section.id];
              return (
                placement && (
                  <SectionPlate
                    key={section.id}
                    section={section}
                    placement={placement}
                    isChosen={section.id === chosenPart}
                  />
                )
              );
            })}
            {isInLineWithStage && (
              <line
                x1={stage.x}
                x2={stage.x}
                y1={frame.top}
                y2={frame.bottom}
                stroke="var(--color-rani)"
                vectorEffect="non-scaling-stroke"
              />
            )}
          </g>
          <MapNames
            sections={sections}
            drawing={drawing}
            chosenPart={chosenPart}
            camera={camera}
            view={view}
          />
          {chosenPlacement && (
            <TurnHandle
              placement={chosenPlacement}
              camera={camera}
              view={view}
              isTurning={isTurning}
            />
          )}
        </svg>
      )}
      <ZoomButtons
        factor={BUTTON_ZOOM}
        canZoomOut={isZoomedIn}
        onZoom={(factor) => zoomBy(factor, middleOfChosen)}
      />
    </div>
  );
};
