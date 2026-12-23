import React from 'react';
import {
  Layer,
  Group,
  Rect,
  Circle,
  RegularPolygon,
  Path,
  Line,
  Star as KonvaStar,
  Arrow as KonvaArrow,
} from 'react-konva';
import { PaperPattern, PDFPageImage } from './canvasElements.jsx';
import KonvaIcon from './KonvaIcon.jsx';
import {
  MINDMAP_STYLES,
  DEFAULT_MINDMAP_STYLE,
  branchAngledPoints,
  branchStraightPoints,
  branchCurvePoints,
} from './mindmap.js';

/**
 * Background export Layer of ProNotebook:
 * Paper background + pattern, PDF background, images, PDF widgets, and shapes/connectors.
 */
export default function NotebookBackgroundLayer({
  pageX,
  pageY,
  isInfiniteCanvas,
  currentPage,
  checkDeselect,
  objectOffset,
  tool,
  selectedId,
  handleDragMove,
  handleDragEnd,
  pushHistory,
  updatePage,
  currentPageIndex,
  selectShape,
  connectorPoints,
  connectorPreviewId,
  insertPolygonVertex,
}) {
  return (
    <Layer name="notebook-export">
      <Group
        x={pageX}
        y={pageY}
        clipX={isInfiniteCanvas ? undefined : 0}
        clipY={isInfiniteCanvas ? undefined : 0}
        clipWidth={isInfiniteCanvas ? undefined : currentPage.width}
        clipHeight={isInfiniteCanvas ? undefined : currentPage.height}
      >
        {/* Page Paper Background */}
        <Rect
          name="background"
          width={currentPage.width}
          height={currentPage.height}
          fill={
            isInfiniteCanvas
              ? 'transparent'
              : currentPage.paperColor === 'yellow'
                ? '#FEF3C7'
                : currentPage.paperColor === 'dark'
                  ? '#1F2937'
                  : 'white'
          }
          shadowColor={isInfiniteCanvas ? 'transparent' : 'rgba(0,0,0,0.15)'}
          shadowBlur={isInfiniteCanvas ? 0 : 20}
          shadowOffsetY={10}
          onClick={checkDeselect}
          onTap={checkDeselect}
        />

        {/* Paper Pattern */}
        {!currentPage.src && !isInfiniteCanvas && currentPage.paperType !== 'blank' && (
          <PaperPattern
            width={currentPage.width}
            height={currentPage.height}
            type={currentPage.paperType || 'lines'}
            color={currentPage.paperColor || 'white'}
          />
        )}

        {/* PDF Render */}
        {currentPage.src && (
          <PDFPageImage src={currentPage.src} width={currentPage.width} height={currentPage.height} />
        )}

        {/* Images */}
        {currentPage.images &&
          currentPage.images.map((img) => (
            <Group
              key={img.id}
              id={img.id}
              name="object"
              x={img.x + objectOffset('images', img.id).x}
              y={img.y + objectOffset('images', img.id).y}
              scaleX={img.scaleX || 1}
              scaleY={img.scaleY || 1}
              rotation={img.rotation || 0}
              draggable={tool === 'pan'}
              listening={['pan', 'lasso', 'select'].includes(tool) || selectedId === img.id}
              onDragMove={(e) => handleDragMove(e, currentPage, img.id)}
              onDragEnd={(e) => {
                handleDragEnd();
                pushHistory();
                const { x, y } = e.target.position();
                updatePage(currentPageIndex, (page) => {
                  const i = page.images.find((im) => im.id === img.id);
                  if (i) {
                    i.x = x;
                    i.y = y;
                  }
                });
              }}
              onTransformEnd={(e) => {
                const node = e.target;
                updatePage(currentPageIndex, (page) => {
                  const i = page.images.find((im) => im.id === img.id);
                  if (i) {
                    i.x = node.x();
                    i.y = node.y();
                    i.scaleX = node.scaleX();
                    i.scaleY = node.scaleY();
                    i.rotation = node.rotation();
                  }
                });
              }}
              onClick={() => {
                if (tool === 'pan' || tool === 'lasso') selectShape(img.id);
              }}
              onTap={() => {
                if (tool === 'pan' || tool === 'lasso') selectShape(img.id);
              }}
            >
              <PDFPageImage src={img.src} width={img.width} height={img.height} />
            </Group>
          ))}

        {/* PDF Widgets */}
        {currentPage.pdfs &&
          currentPage.pdfs.map((pdf) => (
            <Group
              key={pdf.id}
              id={pdf.id}
              name="object"
              x={pdf.x + (objectOffset('pdfs', pdf.id)?.x || 0)}
              y={pdf.y + (objectOffset('pdfs', pdf.id)?.y || 0)}
              scaleX={pdf.scaleX || 1}
              scaleY={pdf.scaleY || 1}
              rotation={pdf.rotation || 0}
              draggable={tool === 'pan' || tool === 'pdfWidget'}
              listening={['pan', 'lasso', 'select', 'pdfWidget'].includes(tool) || selectedId === pdf.id}
              onDragMove={(e) => handleDragMove(e, currentPage, pdf.id)}
              onDragEnd={(e) => {
                handleDragEnd();
                pushHistory();
                const { x, y } = e.target.position();
                updatePage(currentPageIndex, (page) => {
                  const p = page.pdfs.find((i) => i.id === pdf.id);
                  if (p) {
                    p.x = x;
                    p.y = y;
                  }
                });
              }}
              onTransformEnd={(e) => {
                const node = e.target;
                updatePage(currentPageIndex, (page) => {
                  const p = page.pdfs.find((i) => i.id === pdf.id);
                  if (p) {
                    p.x = node.x();
                    p.y = node.y();
                    p.scaleX = node.scaleX();
                    p.scaleY = node.scaleY();
                    p.rotation = node.rotation();
                  }
                });
              }}
              onClick={() => {
                if (['pan', 'lasso', 'pdfWidget'].includes(tool)) selectShape(pdf.id);
              }}
              onTap={() => {
                if (['pan', 'lasso', 'pdfWidget'].includes(tool)) selectShape(pdf.id);
              }}
            >
              {pdf.currentDataUrl ? (
                <PDFPageImage src={pdf.currentDataUrl} width={pdf.width} height={pdf.height} />
              ) : (
                <Rect width={pdf.width} height={pdf.height} fill="#f3f4f6" stroke="#d1d5db" />
              )}
            </Group>
          ))}

        {/* Shapes */}
        {currentPage.shapes &&
          currentPage.shapes.map((s) => {
            if (s.type === 'connector') {
              const { a, b } = connectorPoints(s);
              const styleId = currentPage.mindmapStyle || DEFAULT_MINDMAP_STYLE;
              const style = MINDMAP_STYLES[styleId] || MINDMAP_STYLES.classic;

              let pts = [];
              let isBezier = false;
              if (style.type === 'angled') {
                pts = branchAngledPoints(a, b);
              } else if (style.type === 'straight') {
                pts = branchStraightPoints(a, b);
              } else {
                pts = branchCurvePoints(a, b);
                isBezier = true;
              }

              return (
                <KonvaArrow
                  key={s.id}
                  id={s.id}
                  name="object"
                  points={pts}
                  bezier={isBezier}
                  stroke={s.color}
                  fill={s.color}
                  strokeWidth={s.size || 3}
                  pointerLength={0}
                  pointerWidth={0}
                  hitStrokeWidth={16}
                  lineCap="round"
                  dash={s.id === connectorPreviewId ? [8, 6] : undefined}
                  opacity={s.id === connectorPreviewId ? 0.72 : 1}
                  listening={s.id !== connectorPreviewId}
                  onClick={() => {
                    if (tool === 'pan' || tool === 'lasso' || tool === 'shape') selectShape(s.id);
                  }}
                  onTap={() => {
                    if (tool === 'pan' || tool === 'lasso' || tool === 'shape') selectShape(s.id);
                  }}
                />
              );
            }

            if (s.type === 'icon') {
              return (
                <Group
                  key={s.id}
                  id={s.id}
                  name="object"
                  x={s.x + (objectOffset('shapes', s.id)?.x || 0)}
                  y={s.y + (objectOffset('shapes', s.id)?.y || 0)}
                  scaleX={s.scaleX || 1}
                  scaleY={s.scaleY || 1}
                  rotation={s.rotation || 0}
                  draggable={tool === 'pan'}
                  listening={['pan', 'lasso', 'select'].includes(tool) || selectedId === s.id}
                  onDragMove={(e) => handleDragMove(e, currentPage, s.id)}
                  onDragEnd={(e) => {
                    handleDragEnd();
                    pushHistory();
                    const { x, y } = e.target.position();
                    updatePage(currentPageIndex, (p) => {
                      const obj = p.shapes.find((o) => o.id === s.id);
                      if (obj) {
                        obj.x = x;
                        obj.y = y;
                      }
                    });
                  }}
                  onTransformEnd={(e) => {
                    const node = e.target;
                    updatePage(currentPageIndex, (p) => {
                      const obj = p.shapes.find((o) => o.id === s.id);
                      if (obj) {
                        obj.x = node.x();
                        obj.y = node.y();
                        obj.scaleX = node.scaleX();
                        obj.scaleY = node.scaleY();
                        obj.rotation = node.rotation();
                      }
                    });
                  }}
                  onClick={() => {
                    if (tool === 'pan' || tool === 'lasso' || tool === 'shape') selectShape(s.id);
                  }}
                  onTap={() => {
                    if (tool === 'pan' || tool === 'lasso' || tool === 'shape') selectShape(s.id);
                  }}
                >
                  <KonvaIcon iconName={s.iconName} color={s.color} width={s.width} height={s.height} />
                </Group>
              );
            }

            if (s.type === 'polygon') {
              const off = objectOffset('shapes', s.id);
              const pts =
                off.x || off.y ? s.points.map((v, k) => (k % 2 === 0 ? v + off.x : v + off.y)) : s.points;
              return (
                <Line
                  key={s.id}
                  id={s.id}
                  name="object"
                  points={pts}
                  closed
                  stroke={s.color}
                  strokeWidth={s.size}
                  opacity={s.opacity}
                  lineJoin="round"
                  lineCap="round"
                  hitStrokeWidth={Math.max(12, s.size + 8)}
                  draggable={tool === 'pan'}
                  onClick={() => {
                    if (tool === 'pan' || tool === 'lasso' || tool === 'shape') selectShape(s.id);
                  }}
                  onTap={() => {
                    if (tool === 'pan' || tool === 'lasso' || tool === 'shape') selectShape(s.id);
                  }}
                  onDblClick={() => insertPolygonVertex(s.id)}
                  onDblTap={() => insertPolygonVertex(s.id)}
                  onDragEnd={(e) => {
                    pushHistory();
                    const dx = e.target.x();
                    const dy = e.target.y();
                    e.target.position({ x: 0, y: 0 });
                    updatePage(currentPageIndex, (page) => {
                      const shp = page.shapes.find((sh) => sh.id === s.id);
                      if (shp) shp.points = shp.points.map((v, k) => (k % 2 === 0 ? v + dx : v + dy));
                    });
                  }}
                />
              );
            }

            const width = s.x2 - s.x1;
            const height = s.y2 - s.y1;
            const shapeProps = {
              id: s.id,
              name: 'object',
              x: s.x1 + objectOffset('shapes', s.id).x,
              y: s.y1 + objectOffset('shapes', s.id).y,
              stroke: s.color,
              strokeWidth: s.size,
              opacity: s.opacity,
              scaleX: s.scaleX || 1,
              scaleY: s.scaleY || 1,
              rotation: s.rotation || 0,
              draggable: tool === 'pan',
              listening: ['pan', 'lasso', 'select'].includes(tool) || selectedId === s.id,
              onClick: () => {
                if (tool === 'pan' || tool === 'lasso') selectShape(s.id);
              },
              onTap: () => {
                if (tool === 'pan' || tool === 'lasso') selectShape(s.id);
              },
              onDragEnd: (e) => {
                pushHistory();
                const { x, y } = e.target.position();
                updatePage(currentPageIndex, (page) => {
                  const shp = page.shapes.find((sh) => sh.id === s.id);
                  if (shp) {
                    const dx = x - shp.x1;
                    const dy = y - shp.y1;
                    shp.x1 += dx;
                    shp.x2 += dx;
                    shp.y1 += dy;
                    shp.y2 += dy;
                  }
                });
              },
              onTransformEnd: (e) => {
                const node = e.target;
                updatePage(currentPageIndex, (page) => {
                  const shp = page.shapes.find((sh) => sh.id === s.id);
                  if (shp) {
                    shp.x1 = node.x();
                    shp.y1 = node.y();
                    shp.scaleX = node.scaleX();
                    shp.scaleY = node.scaleY();
                    shp.rotation = node.rotation();
                  }
                });
              },
            };

            if (s.type === 'rect') {
              return <Rect key={s.id} {...shapeProps} width={width} height={height} dash={s.isDashed ? [10, 5] : []} />;
            }
            if (s.type === 'circle') {
              const radius = Math.sqrt(width * width + height * height);
              return <Circle key={s.id} {...shapeProps} radius={radius} />;
            }
            if (s.type === 'triangle') {
              const radius = Math.sqrt(width * width + height * height);
              return <RegularPolygon key={s.id} {...shapeProps} sides={3} radius={radius} />;
            }
            if (s.type === 'line') {
              return (
                <Path
                  key={s.id}
                  {...shapeProps}
                  data={`M 0 0 L ${width} ${height}`}
                  lineCap="round"
                  lineJoin="round"
                />
              );
            }
            if (s.type === 'arrow') {
              return (
                <KonvaArrow
                  key={s.id}
                  {...shapeProps}
                  points={[0, 0, width, height]}
                  pointerLength={20}
                  pointerWidth={20}
                />
              );
            }
            if (s.type === 'star') {
              const radius = Math.sqrt(width * width + height * height) / 2;
              return (
                <KonvaStar
                  key={s.id}
                  {...shapeProps}
                  numPoints={5}
                  innerRadius={radius * 0.4}
                  outerRadius={radius}
                  offsetX={-width / 2}
                  offsetY={-height / 2}
                />
              );
            }
            return null;
          })}
      </Group>
    </Layer>
  );
}
