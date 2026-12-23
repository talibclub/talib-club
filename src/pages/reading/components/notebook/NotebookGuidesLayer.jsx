import React from 'react';
import { Layer, Group, Path, Rect, Text, Circle, Line } from 'react-konva';
import getStroke from 'perfect-freehand';
import { HW } from './theme.js';
import { getSvgPathFromStroke, StrokeShape } from './canvasElements.jsx';

/**
 * Temporary drawing guides layer (Laser, Ruler, Protractor, Writing Strip focus box, Lasso).
 * Kept on its own Konva Layer so it never leaks into exported documents.
 */
export default function NotebookGuidesLayer({
  pageX,
  pageY,
  currentPage,
  laserLines,
  rulerOn,
  readonly,
  ruler,
  setRuler,
  protractorOn,
  protractor,
  setProtractor,
  zoomWriter,
  writerFocus,
  writerBoxW,
  writerBoxH,
  tool,
  lassoPath,
  hasSelection,
  lassoGroupPos,
  setLassoGroupPos,
  lassoBounds,
  selectedLassoLines,
}) {
  return (
    <Layer>
      <Group
        x={pageX}
        y={pageY}
        clipX={0}
        clipY={0}
        clipWidth={currentPage.width}
        clipHeight={currentPage.height}
      >
        {/* Laser Lines */}
        {laserLines.map((line) => {
          const pointPairs = [];
          for (let p = 0; p < line.points.length; p += 2) {
            pointPairs.push([line.points[p], line.points[p + 1]]);
          }
          const stroke = getStroke(pointPairs, {
            size: Math.max(8, (line.size || 4) * 1.5),
            thinning: 0.5,
            smoothing: 0.5,
            streamline: 0.5,
          });
          const pathData = getSvgPathFromStroke(stroke);
          return (
            <Group key={`laser-${line.id}`}>
              <Path
                data={pathData}
                fill={line.color || 'red'}
                opacity={0.3}
                shadowColor={line.color || 'red'}
                shadowBlur={15}
                shadowOpacity={1}
              />
              <Path data={pathData} fill="white" />
            </Group>
          );
        })}

        {/* Ruler: draggable body plus a handle at the far end for rotation */}
        {rulerOn && !readonly && (() => {
          const rad = (ruler.angle * Math.PI) / 180;
          const hx = ruler.x + Math.cos(rad) * ruler.length;
          const hy = ruler.y + Math.sin(rad) * ruler.length;
          const ticks = [];
          for (let d = 0; d <= ruler.length; d += 20) {
            const long = d % 100 === 0;
            ticks.push(
              <Path
                key={`tk-${d}`}
                data={`M ${d} 0 L ${d} ${long ? 16 : 9}`}
                stroke="rgba(10,89,247,0.55)"
                strokeWidth={1}
              />
            );
          }
          return (
            <>
              <Group
                name="ruler"
                x={ruler.x}
                y={ruler.y}
                rotation={ruler.angle}
                draggable
                onDragEnd={(e) => setRuler((r) => ({ ...r, x: e.target.x(), y: e.target.y() }))}
              >
                <Rect
                  width={ruler.length}
                  height={58}
                  fill="rgba(10,89,247,0.10)"
                  stroke="rgba(10,89,247,0.45)"
                  strokeWidth={1}
                  cornerRadius={4}
                />
                {ticks}
                <Text
                  text={`${Math.round(((ruler.angle % 360) + 360) % 360)}°`}
                  x={10}
                  y={34}
                  fontSize={14}
                  fill={HW.accent}
                  fontFamily="Kanit, sans-serif"
                />
              </Group>
              <Circle
                name="ruler-handle"
                x={hx}
                y={hy}
                radius={13}
                fill="white"
                stroke={HW.accent}
                strokeWidth={2}
                draggable
                onDragMove={(e) => {
                  const nx = e.target.x();
                  const ny = e.target.y();
                  let deg = (Math.atan2(ny - ruler.y, nx - ruler.x) * 180) / Math.PI;
                  const near = Math.round(deg / 15) * 15;
                  if (Math.abs(deg - near) < 3) deg = near;
                  setRuler((r) => ({ ...r, angle: deg }));
                }}
                onDragEnd={(e) => {
                  const rad2 = (ruler.angle * Math.PI) / 180;
                  e.target.position({
                    x: ruler.x + Math.cos(rad2) * ruler.length,
                    y: ruler.y + Math.sin(rad2) * ruler.length,
                  });
                }}
              />
            </>
          );
        })()}

        {/* Protractor: half-circle guide with 0–180° markings, draggable + rotatable */}
        {protractorOn && !readonly && (() => {
          const r = protractor.radius;
          const rad = (protractor.angle * Math.PI) / 180;
          const hx = protractor.x + Math.cos(rad) * r;
          const hy = protractor.y + Math.sin(rad) * r;
          const rim = [];
          for (let d = 0; d <= 180; d += 3) {
            const a = (d * Math.PI) / 180;
            rim.push(r * Math.cos(a), -r * Math.sin(a));
          }
          const ticks = [];
          const labels = [];
          for (let d = 0; d <= 180; d += 10) {
            const a = (d * Math.PI) / 180;
            const long = d % 30 === 0;
            const tl = long ? 15 : 8;
            ticks.push(
              <Line
                key={`pt-${d}`}
                points={[
                  r * Math.cos(a),
                  -r * Math.sin(a),
                  (r - tl) * Math.cos(a),
                  -(r - tl) * Math.sin(a),
                ]}
                stroke="rgba(10,89,247,0.6)"
                strokeWidth={1}
              />
            );
            if (long) {
              labels.push(
                <Text
                  key={`pl-${d}`}
                  text={`${d}`}
                  x={(r - 30) * Math.cos(a) - 8}
                  y={-(r - 30) * Math.sin(a) - 6}
                  fontSize={12}
                  fill={HW.accent}
                  fontFamily="Kanit, sans-serif"
                />
              );
            }
          }
          return (
            <>
              <Group
                name="protractor"
                x={protractor.x}
                y={protractor.y}
                rotation={protractor.angle}
                draggable
                onDragEnd={(e) => setProtractor((p) => ({ ...p, x: e.target.x(), y: e.target.y() }))}
              >
                <Line points={rim} closed fill="rgba(10,89,247,0.06)" stroke="rgba(10,89,247,0.5)" strokeWidth={1} />
                <Line points={[-r, 0, r, 0]} stroke="rgba(10,89,247,0.55)" strokeWidth={1.5} />
                {ticks}
                {labels}
                <Circle x={0} y={0} radius={4} fill={HW.accent} />
                <Text
                  text={`${Math.round(((protractor.angle % 360) + 360) % 360)}°`}
                  x={-14}
                  y={12}
                  fontSize={13}
                  fill={HW.accent}
                  fontFamily="Kanit, sans-serif"
                />
              </Group>
              <Circle
                name="protractor-handle"
                x={hx}
                y={hy}
                radius={12}
                fill="white"
                stroke={HW.accent}
                strokeWidth={2}
                draggable
                onDragMove={(e) => {
                  const nx = e.target.x();
                  const ny = e.target.y();
                  let deg = (Math.atan2(ny - protractor.y, nx - protractor.x) * 180) / Math.PI;
                  const near = Math.round(deg / 15) * 15;
                  if (Math.abs(deg - near) < 3) deg = near;
                  setProtractor((p) => ({ ...p, angle: deg }));
                }}
                onDragEnd={(e) => {
                  const r2 = (protractor.angle * Math.PI) / 180;
                  e.target.position({
                    x: protractor.x + Math.cos(r2) * protractor.radius,
                    y: protractor.y + Math.sin(r2) * protractor.radius,
                  });
                }}
              />
            </>
          );
        })()}

        {/* Shows which slice of the page the zoom-in writing strip is showing */}
        {zoomWriter && (
          <Rect
            x={writerFocus.x}
            y={writerFocus.y}
            width={writerBoxW}
            height={writerBoxH}
            stroke={HW.accent}
            strokeWidth={1.5}
            dash={[7, 5]}
            fill="rgba(10,89,247,0.05)"
            cornerRadius={3}
            listening={false}
          />
        )}

        {/* Lasso path being drawn */}
        {tool === 'lasso' && lassoPath && !hasSelection && (
          <Line
            points={lassoPath}
            stroke={HW.accent}
            strokeWidth={1.5}
            dash={[6, 4]}
            closed
            fill="rgba(10,89,247,0.06)"
            lineCap="round"
            lineJoin="round"
          />
        )}

        {/* Lasso Selected Group & Selection Box */}
        {hasSelection && (
          <Group
            name="lasso-group"
            draggable
            x={lassoGroupPos.x}
            y={lassoGroupPos.y}
            onDragMove={(e) => setLassoGroupPos({ x: e.target.x(), y: e.target.y() })}
            onDragEnd={(e) => setLassoGroupPos({ x: e.target.x(), y: e.target.y() })}
          >
            {lassoBounds && (
              <Rect
                x={lassoBounds.minX - 6}
                y={lassoBounds.minY - 6}
                width={lassoBounds.maxX - lassoBounds.minX + 12}
                height={lassoBounds.maxY - lassoBounds.minY + 12}
                fill="rgba(0,0,0,0.001)"
              />
            )}
            {lassoBounds && (
              <Rect
                x={lassoBounds.minX - 6}
                y={lassoBounds.minY - 6}
                width={lassoBounds.maxX - lassoBounds.minX + 12}
                height={lassoBounds.maxY - lassoBounds.minY + 12}
                stroke={HW.accent}
                strokeWidth={1.5}
                dash={[6, 4]}
                fill="rgba(10,89,247,0.04)"
                cornerRadius={4}
              />
            )}
            {selectedLassoLines.map((line, i) => (
              <StrokeShape key={`lasso-line-${i}`} line={line} />
            ))}
          </Group>
        )}
      </Group>
    </Layer>
  );
}
