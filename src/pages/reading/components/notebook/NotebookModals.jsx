import React, { lazy, Suspense } from 'react';
import { Link2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { HW } from './theme.js';
import { nextImageId } from './notebookAssets.js';
import { restoreNotebookVersion } from '../../../../lib/driveStorage.js';

const ColorPickerPanel = lazy(() => import('../ColorPickerPanel'));
const CropModal = lazy(() => import('../CropModal'));
const BookSnipModal = lazy(() => import('../BookSnipModal'));
const PaperTemplateModal = lazy(() => import('./PaperTemplateModal.jsx'));
const NotebookHistoryModal = lazy(() => import('./NotebookHistoryModal.jsx'));
const ExportModal = lazy(() => import('./ExportModal.jsx'));

/**
 * Lazy-loaded modal dialogs & overlays for ProNotebook.
 * Keeps heavy modal code (Crop, BookSnip, Export, History, Templates) out of the initial canvas chunk.
 */
export default function NotebookModals({
  showLassoPalette,
  lassoBounds,
  hasSelection,
  penColor,
  customColors,
  recolorLassoSelection,
  rememberCustomColor,
  setShowLassoPalette,
  showPageSettings,
  readonly,
  pages,
  currentPageIndex,
  setShowPageSettings,
  pushHistory,
  setPages,
  updatePage,
  showNotebookHistory,
  uid,
  notebookId,
  setShowNotebookHistory,
  isSaving,
  onRestoreVersion,
  showExport,
  exportFormat,
  setExportFormat,
  exportScope,
  setExportScope,
  exporting,
  runExport,
  setShowExport,
  tool,
  activeBook,
  currentPage,
  pageX,
  pageY,
  scale,
  position,
  setBookSnipInitialPage,
  setShowBookSnip,
  showBookSnip,
  bookSnipInitialPage,
  croppingImageId,
  setCroppingImageId,
}) {
  return (
    <Suspense fallback={null}>
      {/* Full palette for a lasso selection */}
      {showLassoPalette && lassoBounds && hasSelection && (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            bottom: 100,
            transform: 'translateX(-50%)',
            zIndex: 4000,
          }}
        >
          <ColorPickerPanel
            color={penColor}
            recentColors={customColors}
            onChange={(c) => recolorLassoSelection(c)}
            onCommit={(c) => {
              recolorLassoSelection(c);
              rememberCustomColor(c);
              setShowLassoPalette(false);
            }}
            onClose={() => setShowLassoPalette(false)}
          />
        </div>
      )}

      {/* Paper template picker */}
      {showPageSettings && !readonly && (
        <PaperTemplateModal
          page={pages[currentPageIndex] || {}}
          onClose={() => setShowPageSettings(false)}
          onApply={(patch, allPages) => {
            pushHistory();
            if (allPages) {
              setPages((prev) => prev.map((p) => (p.src ? p : { ...p, ...patch })));
              toast.success('อัปเดตแม่แบบกระดาษทุกหน้าแล้ว');
            } else {
              updatePage(currentPageIndex, (p) => {
                Object.assign(p, patch);
              });
            }
          }}
        />
      )}

      {/* Version history modal */}
      {showNotebookHistory && uid && (
        <NotebookHistoryModal
          uid={uid}
          notebookId={notebookId}
          readonly={readonly}
          onClose={() => setShowNotebookHistory(false)}
          onRestore={async (fileId, expectedFileId) => {
            if (isSaving || readonly) throw new Error('กรุณารอการบันทึกให้เสร็จก่อนย้อนคืน');
            await onRestoreVersion(async () => {
              await restoreNotebookVersion(uid, notebookId, fileId, expectedFileId);
            });
          }}
        />
      )}

      {/* Export modal */}
      {showExport && (
        <ExportModal
          format={exportFormat}
          setFormat={setExportFormat}
          scope={exportScope}
          setScope={setExportScope}
          exporting={exporting}
          pageCount={pages.length}
          currentIndex={currentPageIndex}
          onExport={runExport}
          onClose={() => setShowExport(false)}
        />
      )}

      {/* Jump-back link on book snips */}
      {!readonly &&
        tool === 'pan' &&
        activeBook?.book?.fileUrl &&
        currentPage.images
          ?.filter((im) => im.sourcePage)
          .map((im) => {
            const left = (im.x + (im.width || 0) * (im.scaleX || 1) + pageX) * scale + position.x;
            const top = (im.y + pageY) * scale + position.y;
            return (
              <button
                key={`srclink-${im.id}`}
                title={`ไปหน้า ${im.sourcePage} ในหนังสือต้นฉบับ`}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  setBookSnipInitialPage(im.sourcePage);
                  setShowBookSnip(true);
                }}
                style={{
                  position: 'absolute',
                  left: left - 28,
                  top: top + 4,
                  zIndex: 58,
                  height: 24,
                  padding: '0 7px',
                  borderRadius: 8,
                  border: 'none',
                  background: HW.accent,
                  color: 'white',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 3,
                  fontSize: 11,
                  fontWeight: 600,
                  boxShadow: '0 2px 6px rgba(0,0,0,0.25)',
                }}
              >
                <Link2 size={12} strokeWidth={2.4} /> น.{im.sourcePage}
              </button>
            );
          })}

      {/* Book snip modal */}
      {showBookSnip && activeBook?.book?.fileUrl && (
        <BookSnipModal
          fileUrl={activeBook.book.fileUrl}
          initialPage={bookSnipInitialPage}
          onClose={() => setShowBookSnip(false)}
          onInsert={({ src, width, height, pageNum }) => {
            const w = Math.min(Math.min(440, currentPage.width * 0.75), width);
            const h = height * (w / width);
            pushHistory();
            updatePage(currentPageIndex, (page) => {
              if (!page.images) page.images = [];
              page.images.push({
                id: nextImageId(),
                src,
                x: (currentPage.width - w) / 2,
                y: 60,
                width: w,
                height: h,
                sourcePage: pageNum,
              });
            });
            setShowBookSnip(false);
            toast.success('แปะภาพจากหนังสือลงโน้ตแล้ว เลือกเครื่องมือเลื่อน (มือ) เพื่อจัดตำแหน่ง');
          }}
        />
      )}

      {/* Crop Modal Overlay */}
      {croppingImageId &&
        (() => {
          const img = currentPage.images?.find((i) => i.id === croppingImageId);
          if (!img) return null;
          return (
            <CropModal
              imageUrl={img.src}
              onCancel={() => setCroppingImageId(null)}
              onCropComplete={(newUrl) => {
                pushHistory();
                updatePage(currentPageIndex, (page) => {
                  const i = page.images.find((im) => im.id === croppingImageId);
                  if (i) i.src = newUrl;
                });
                setCroppingImageId(null);
                toast.success('ครอบตัดรูปภาพเรียบร้อย');
              }}
            />
          );
        })()}
    </Suspense>
  );
}
