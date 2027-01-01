import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Loader2,
  RotateCcw,
  RotateCw,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  clampCropPan,
  clampCropZoom,
  computeCropDrawTransform,
  exportCroppedSquareAvatar,
  loadImageForCrop,
  MAX_CROP_ZOOM,
  MIN_CROP_ZOOM,
  normalizeQuarterRotation,
  type LoadedCropImage,
  type QuarterRotationDeg,
} from '../services/avatarUpload';
import { audioManager } from '../game/audio';

interface AvatarCropModalProps {
  file: File;
  busy?: boolean;
  onCancel: () => void;
  onApply: (croppedDataUrl: string) => Promise<void> | void;
}

const DEFAULT_STAGE_PX = 272;
const MINI_PREVIEW_PX = 44;

export function AvatarCropModal({
  file,
  busy = false,
  onCancel,
  onApply,
}: AvatarCropModalProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState<number>(DEFAULT_STAGE_PX);
  const [loaded, setLoaded] = useState<LoadedCropImage | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(MIN_CROP_ZOOM);
  const [panX, setPanX] = useState<number>(0);
  const [panY, setPanY] = useState<number>(0);
  const [rotationDeg, setRotationDeg] = useState<QuarterRotationDeg>(0);
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);

  const isWorking = busy || applying;

  // Track active pointer coordinates for drag-pan + two-finger pinch zoom
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragOriginRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const pinchOriginRef = useRef<{ dist: number; zoom: number } | null>(null);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width >= 160) {
        setStageSize(Math.round(rect.width));
      }
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    return undefined;
  }, [loaded]);

  useEffect(() => {
    let active = true;
    let currentLoaded: LoadedCropImage | null = null;
    setLoaded(null);
    setLoadError(null);
    setApplyError(null);
    setZoom(MIN_CROP_ZOOM);
    setPanX(0);
    setPanY(0);
    setRotationDeg(0);

    loadImageForCrop(file)
      .then((res) => {
        if (!active) {
          res.cleanup();
          return;
        }
        currentLoaded = res;
        setLoaded(res);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Unable to open this image. Please choose a JPG, PNG, or WebP photo.',
        );
      });

    return () => {
      active = false;
      currentLoaded?.cleanup();
    };
  }, [file]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (!isWorking) {
          onCancel();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isWorking, onCancel]);

  const drawTransform = useMemo(() => {
    if (!loaded) return null;
    return computeCropDrawTransform({
      imageWidth: loaded.width,
      imageHeight: loaded.height,
      viewportSize: stageSize,
      zoom,
      panX,
      panY,
      rotationDeg,
    });
  }, [loaded, stageSize, zoom, panX, panY, rotationDeg]);

  const applyClampedPan = useCallback(
    (
      nextPanX: number,
      nextPanY: number,
      nextZoom: number = zoom,
      nextRot: QuarterRotationDeg = rotationDeg,
    ) => {
      if (!loaded) return;
      const clamped = clampCropPan({
        panX: nextPanX,
        panY: nextPanY,
        zoom: nextZoom,
        imageWidth: loaded.width,
        imageHeight: loaded.height,
        rotationDeg: nextRot,
        viewportSize: stageSize,
      });
      setPanX(clamped.panX);
      setPanY(clamped.panY);
    },
    [loaded, stageSize, zoom, rotationDeg],
  );

  const handleZoomChange = useCallback(
    (rawZoom: number) => {
      setApplyError(null);
      const nextZoom = clampCropZoom(rawZoom);
      setZoom(nextZoom);
      if (loaded) {
        const clamped = clampCropPan({
          panX,
          panY,
          zoom: nextZoom,
          imageWidth: loaded.width,
          imageHeight: loaded.height,
          rotationDeg,
          viewportSize: stageSize,
        });
        setPanX(clamped.panX);
        setPanY(clamped.panY);
      }
    },
    [loaded, panX, panY, rotationDeg, stageSize],
  );

  const handleRotate90 = () => {
    if (!loaded || isWorking) return;
    audioManager.playMenuClick();
    setApplyError(null);
    const nextRot = normalizeQuarterRotation(rotationDeg + 90);
    const rotatedPanX = -panY;
    const rotatedPanY = panX;
    const clamped = clampCropPan({
      panX: rotatedPanX,
      panY: rotatedPanY,
      zoom,
      imageWidth: loaded.width,
      imageHeight: loaded.height,
      rotationDeg: nextRot,
      viewportSize: stageSize,
    });
    setRotationDeg(nextRot);
    setPanX(clamped.panX);
    setPanY(clamped.panY);
  };

  const handleResetCrop = () => {
    if (!loaded || isWorking) return;
    audioManager.playMenuClick();
    setZoom(MIN_CROP_ZOOM);
    setPanX(0);
    setPanY(0);
    setRotationDeg(0);
    setApplyError(null);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!loaded || isWorking) return;
    e.preventDefault();
    setApplyError(null);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic event environments lacking setPointerCapture
    }
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 1) {
      dragOriginRef.current = { x: e.clientX, y: e.clientY, panX, panY };
      pinchOriginRef.current = null;
    } else if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchOriginRef.current = { dist: Math.max(8, dist), zoom };
      dragOriginRef.current = null;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!loaded || isWorking) return;
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size >= 2 && pinchOriginRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const scaleRatio = dist / pinchOriginRef.current.dist;
      handleZoomChange(pinchOriginRef.current.zoom * scaleRatio);
      return;
    }

    if (pointersRef.current.size === 1 && dragOriginRef.current) {
      const dx = e.clientX - dragOriginRef.current.x;
      const dy = e.clientY - dragOriginRef.current.y;
      applyClampedPan(dragOriginRef.current.panX + dx, dragOriginRef.current.panY + dy);
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size === 1) {
      const remaining = Array.from(pointersRef.current.values())[0];
      dragOriginRef.current = { x: remaining.x, y: remaining.y, panX, panY };
      pinchOriginRef.current = null;
    } else if (pointersRef.current.size === 0) {
      dragOriginRef.current = null;
      pinchOriginRef.current = null;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!loaded || isWorking) return;
    e.preventDefault();
    const step = -e.deltaY * 0.002;
    handleZoomChange(zoom + step);
  };

  const handleApplyCrop = async () => {
    if (!loaded || !drawTransform || isWorking) return;
    audioManager.playMenuClick();
    setApplyError(null);
    setApplying(true);
    try {
      const dataUrl = exportCroppedSquareAvatar({
        image: loaded.image,
        imageWidth: loaded.width,
        imageHeight: loaded.height,
        viewportSize: stageSize,
        zoom: drawTransform.zoom,
        panX: drawTransform.panX,
        panY: drawTransform.panY,
        rotationDeg: drawTransform.rotationDeg,
      });
      await onApply(dataUrl);
    } catch (err) {
      setApplyError(
        err instanceof Error ? err.message : 'Unable to save cropped profile picture.',
      );
      setApplying(false);
    }
  };

  const miniScaleFactor = MINI_PREVIEW_PX / Math.max(1, stageSize);

  return (
    <div
      data-testid="avatar-crop-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Crop profile picture"
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget && !isWorking) {
          onCancel();
        }
      }}
      className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[340px] rounded-3xl bg-[#261409] border-2 border-[#f59e0b] p-4 text-[#fff8eb] shadow-[0_24px_60px_rgba(0,0,0,0.85)] max-h-[92vh] flex flex-col gap-3"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-xl bg-[#381d0e] border border-[#f59e0b]/60 flex items-center justify-center text-[#fbbf24] shrink-0">
              <Upload className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="font-laser uppercase text-base sm:text-lg text-[#fde68a] leading-none truncate">
                Crop Picture
              </h3>
              <p className="text-[10px] font-semibold text-[#fde68a]/70 mt-0.5 truncate">
                Drag &amp; zoom to frame your 1:1 avatar
              </p>
            </div>
          </div>

          {loaded && drawTransform && (
            <div className="flex items-center gap-2 shrink-0">
              <div
                aria-hidden="true"
                className="relative w-11 h-11 rounded-full overflow-hidden border-2 border-[#fde047] bg-[#1a0d05] shadow-md shrink-0"
              >
                <img
                  src={loaded.objectUrl}
                  alt=""
                  draggable={false}
                  style={{
                    position: 'absolute',
                    left: `${drawTransform.centerX * miniScaleFactor - loaded.width / 2}px`,
                    top: `${drawTransform.centerY * miniScaleFactor - loaded.height / 2}px`,
                    width: `${loaded.width}px`,
                    height: `${loaded.height}px`,
                    maxWidth: 'none',
                    maxHeight: 'none',
                    transformOrigin: 'center center',
                    transform: `rotate(${drawTransform.rotationDeg}deg) scale(${
                      drawTransform.effectiveScale * miniScaleFactor
                    })`,
                  }}
                />
              </div>
              <button
                type="button"
                aria-label="Close cropper"
                data-testid="avatar-crop-close-btn"
                disabled={isWorking}
                onClick={onCancel}
                className="min-w-[38px] min-h-[38px] rounded-xl bg-[#1a0d05] hover:bg-[#381d0e] disabled:opacity-50 border border-[#78350f] flex items-center justify-center text-[#fde68a] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {(!loaded || !drawTransform) && (
            <button
              type="button"
              aria-label="Close cropper"
              data-testid="avatar-crop-close-btn"
              disabled={isWorking}
              onClick={onCancel}
              className="min-w-[38px] min-h-[38px] rounded-xl bg-[#1a0d05] hover:bg-[#381d0e] disabled:opacity-50 border border-[#78350f] flex items-center justify-center text-[#fde68a] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Scrollable cropper body so bottom actions stay unclipped on short viewports */}
        <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-0.5">
        {/* Locked 1:1 Interactive Square Stage */}
        {loadError ? (
          <div
            data-testid="avatar-crop-load-error"
            className="w-full aspect-square rounded-2xl bg-[#1a0d05] border-2 border-[#ef4444]/60 p-5 flex flex-col items-center justify-center text-center gap-2"
          >
            <p className="text-xs font-bold text-[#fca5a5] leading-relaxed">{loadError}</p>
          </div>
        ) : !loaded || !drawTransform ? (
          <div className="w-full aspect-square rounded-2xl bg-[#1a0d05] border-2 border-[#78350f] flex flex-col items-center justify-center gap-2 text-xs font-bold text-[#fde68a]/80">
            <Loader2 className="w-6 h-6 animate-spin text-[#fbbf24]" />
            <span>Loading photo...</span>
          </div>
        ) : (
          <div
            ref={stageRef}
            data-testid="avatar-crop-stage"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            onWheel={handleWheel}
            className="relative w-full aspect-square max-w-[290px] mx-auto rounded-2xl overflow-hidden bg-[#1a0d05] border-2 border-[#f59e0b] touch-none select-none cursor-grab active:cursor-grabbing shadow-inner"
          >
            <img
              data-testid="avatar-crop-image"
              src={loaded.objectUrl}
              alt="Crop preview"
              draggable={false}
              style={{
                position: 'absolute',
                left: `${drawTransform.centerX - loaded.width / 2}px`,
                top: `${drawTransform.centerY - loaded.height / 2}px`,
                width: `${loaded.width}px`,
                height: `${loaded.height}px`,
                maxWidth: 'none',
                maxHeight: 'none',
                transformOrigin: 'center center',
                transform: `rotate(${drawTransform.rotationDeg}deg) scale(${drawTransform.effectiveScale})`,
                pointerEvents: 'none',
              }}
            />

            {/* 3x3 Rule of Thirds Grid Overlay */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
            >
              <div className="absolute inset-y-0 left-1/3 w-px bg-white/25" />
              <div className="absolute inset-y-0 left-2/3 w-px bg-white/25" />
              <div className="absolute inset-x-0 top-1/3 h-px bg-white/25" />
              <div className="absolute inset-x-0 top-2/3 h-px bg-white/25" />
              {/* Circular Avatar Framing Ring */}
              <div className="absolute inset-0 rounded-full border-2 border-[#fde047]/80 shadow-[0_0_0_999px_rgba(12,6,2,0.32)]" />
            </div>
          </div>
        )}

        {/* Zoom Slider + Rotate 90° + Reset Crop */}
        {loaded && drawTransform && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 rounded-2xl bg-[#1a0d05] border border-[#78350f] px-3 py-2">
              <button
                type="button"
                aria-label="Zoom out"
                disabled={isWorking || zoom <= MIN_CROP_ZOOM}
                onClick={() => handleZoomChange(zoom - 0.25)}
                className="w-7 h-7 rounded-lg bg-[#261409] hover:bg-[#381d0e] disabled:opacity-40 flex items-center justify-center text-[#fde68a] cursor-pointer shrink-0"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <input
                type="range"
                aria-label="Zoom crop"
                data-testid="avatar-crop-zoom-slider"
                min={MIN_CROP_ZOOM}
                max={MAX_CROP_ZOOM}
                step={0.02}
                value={zoom}
                disabled={isWorking}
                onChange={(e) => handleZoomChange(Number.parseFloat(e.target.value))}
                className="flex-1 accent-[#f59e0b] cursor-pointer"
              />
              <button
                type="button"
                aria-label="Zoom in"
                disabled={isWorking || zoom >= MAX_CROP_ZOOM}
                onClick={() => handleZoomChange(zoom + 0.25)}
                className="w-7 h-7 rounded-lg bg-[#261409] hover:bg-[#381d0e] disabled:opacity-40 flex items-center justify-center text-[#fde68a] cursor-pointer shrink-0"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-extrabold tabular-nums text-[#fde68a] w-10 text-right shrink-0">
                {zoom.toFixed(1)}x
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="avatar-crop-rotate-btn"
                disabled={isWorking}
                onClick={handleRotate90}
                className="min-h-[44px] px-3 rounded-xl bg-[#1a0d05] hover:bg-[#381d0e] disabled:opacity-50 border border-[#78350f] text-xs font-bold text-[#fde68a] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5 text-[#fbbf24]" />
                <span>Rotate 90°</span>
              </button>
              <button
                type="button"
                data-testid="avatar-crop-reset-btn"
                disabled={isWorking}
                onClick={handleResetCrop}
                className="min-h-[44px] px-3 rounded-xl bg-[#1a0d05] hover:bg-[#381d0e] disabled:opacity-50 border border-[#78350f] text-xs font-bold text-[#fde68a] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#fbbf24]" />
                <span>Reset Crop</span>
              </button>
            </div>
          </div>
        )}

        {applyError && (
          <p
            role="alert"
            data-testid="avatar-crop-error"
            className="text-xs font-bold text-[#f87171] leading-snug"
          >
            {applyError}
          </p>
        )}
        </div>

        {/* Cancel / Apply Crop */}
        <div className="flex items-center gap-2 pt-0.5 shrink-0">
          <button
            type="button"
            data-testid="avatar-crop-cancel-btn"
            disabled={isWorking}
            onClick={onCancel}
            className="min-h-[44px] px-4 rounded-xl bg-[#1a0d05] hover:bg-[#381d0e] disabled:opacity-50 border border-[#78350f] text-xs font-bold text-[#fde68a] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="avatar-crop-apply-btn"
            disabled={!loaded || !drawTransform || Boolean(loadError) || isWorking}
            onClick={() => void handleApplyCrop()}
            className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] disabled:opacity-50 active:scale-[0.98] text-[#231208] font-laser uppercase text-sm border border-[#fef08a] shadow-[0_3px_0_#92400e] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {isWorking ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Check className="w-4 h-4 shrink-0" />
                <span>Apply Crop</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
