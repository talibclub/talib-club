import React from 'react';
import { Stage, Layer, Rect } from 'react-konva';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { HW, DRAW_CURSOR } from './theme.js';
import { PaperPattern, PDFPageImage, CommittedStrokes, StrokeShape } from './canvasElements.jsx';

/**
 * Zoom-in writing strip docked at the bottom of the notebook canvas.
 */
export default function WritingStripOverlay({
  WRITER_H,
  WRITER_ZOOM,
  writerBoxW,
  writerBoxH,
  writerFocus,
  moveWriterFocus,
  setZoomWriter,
  writerStageRef,
  dimensions,
  handleWriterDown,
  handleWriterMove,
  handleWriterUp,
  currentPage,
  visibleLines,
  playbackTime,
  nowPlaying,
  liveStroke,
}) {
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: WRITER_H + 44,
        zIndex: 45,
        background: HW.surface,
        backdropFilter: HW.blur,
        WebkitBackdropFilter: HW.blur,
        borderTop: `1px solid ${HW.hairline}`,
        boxShadow: '0 -6px 24px rgba(0,0,0,0.08)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Strip controls */}
      <div
        style={{
          height: 44,
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 12px',
          borderBottom: `1px solid ${HW.hairline}`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button
            title="เลื่อนซ้าย"
            onClick={() => moveWriterFocus(-writerBoxW * 0.45, 0)}
            style={{
              width: 32,
              height: 32,
              borderRadius: 9,
              border: 'none',
              background: 'transparent',
              color: HW.text,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ChevronLeft size={19} strokeWidth={1.8} />
          </button>
          <button
            title="เลื่อนขวา"
            onClick={() => moveWriterFocus(writerBoxW * 0.45, 0)}
            style={{
              width: 32,
              height: 32,
              borderRadius: 9,
              border: 'none',
              background: 'transparent',
              color: HW.text,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ChevronRight size={19} strokeWidth={1.8} />
          </button>
          <button
            title="บรรทัดถัดไป"
            onClick={() => moveWriterFocus(-writerFocus.x, writerBoxH * 0.62)}
            style={{
              marginLeft: 6,
              padding: '5px 12px',
              borderRadius: 9,
              border: 'none',
              background: HW.accentSoft,
              color: HW.accent,
              fontSize: 12.5,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            บรรทัดถัดไป
          </button>
          <button
            title="ขึ้นบน"
            onClick={() => moveWriterFocus(0, -writerBoxH * 0.62)}
            style={{
              padding: '5px 12px',
              borderRadius: 9,
              border: 'none',
              background: 'transparent',
              color: HW.textDim,
              fontSize: 12.5,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            ขึ้นบน
          </button>
        </div>
        <button
          onClick={() => setZoomWriter(false)}
          style={{
            padding: '5px 12px',
            borderRadius: 9,
            border: `1px solid ${HW.hairline}`,
            background: 'white',
            color: HW.text,
            fontSize: 12.5,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          ปิด
        </button>
      </div>

      <Stage
        ref={writerStageRef}
        width={dimensions.width}
        height={WRITER_H}
        scaleX={WRITER_ZOOM}
        scaleY={WRITER_ZOOM}
        x={-writerFocus.x * WRITER_ZOOM}
        y={-writerFocus.y * WRITER_ZOOM}
        onPointerDown={handleWriterDown}
        onPointerMove={handleWriterMove}
        onPointerUp={handleWriterUp}
        onPointerCancel={handleWriterUp}
        style={{ touchAction: 'none', cursor: DRAW_CURSOR }}
      >
        <Layer>
          <Rect
            width={currentPage.width}
            height={currentPage.height}
            fill={
              currentPage.paperColor === 'yellow'
                ? '#FEF3C7'
                : currentPage.paperColor === 'dark'
                  ? '#1F2937'
                  : 'white'
            }
          />
          {!currentPage.src && currentPage.paperType !== 'blank' && (
            <PaperPattern
              width={currentPage.width}
              height={currentPage.height}
              type={currentPage.paperType || 'lines'}
              color={currentPage.paperColor || 'white'}
            />
          )}
          {currentPage.src && (
            <PDFPageImage src={currentPage.src} width={currentPage.width} height={currentPage.height} />
          )}
        </Layer>
        <Layer>
          <CommittedStrokes
            lines={visibleLines || currentPage.lines}
            playbackTime={playbackTime}
            nowPlayingId={nowPlaying?.id}
          />
          {liveStroke && <StrokeShape line={liveStroke} />}
        </Layer>
      </Stage>
    </div>
  );
}
