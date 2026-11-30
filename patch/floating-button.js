/* Draggable entry point for downloading the current video. */
(() => {
  const ID = 'douyin-addon-floating-download';
  const KEY = 'floatingDownloadPositionV1';
  const MARGIN = 12;
  const SIZE = 48;
  const DRAG_THRESHOLD = 6;

  globalThis.__douyinCreateFloatingButton = (options) => {
    globalThis.__douyinFloatingButton?.dispose();
    document.getElementById(ID)?.remove();

    const button = document.createElement('button');
    button.id = ID;
    button.className = 'douyin-addon-download-button';
    button.type = 'button';
    button.hidden = true;
    button.title = '下载当前视频 · 按住拖动可调整位置';
    button.setAttribute('aria-label', '下载当前视频');
    const icon = document.createElement('img');
    icon.src = options.icon;
    icon.alt = '';
    icon.draggable = false;
    button.append(icon);

    let activeVideo = null;
    let activeSignature = '';
    let savedPosition = null;
    let drag = null;
    let suppressClickUntil = 0;
    let frame = 0;
    let positionRevision = 0;
    let disposed = false;

    function bounds() {
      const viewport = window.visualViewport;
      const width = Math.min(window.innerWidth, viewport?.width || Infinity);
      const height = Math.min(window.innerHeight, viewport?.height || Infinity);
      const left = viewport?.offsetLeft || 0;
      const top = viewport?.offsetTop || 0;
      const marginX = Math.min(MARGIN, Math.max(0, (width - SIZE) / 2));
      const marginY = Math.min(MARGIN, Math.max(0, (height - SIZE) / 2));
      return {
        minX: left + marginX,
        minY: top + marginY,
        maxX: left + Math.max(marginX, width - SIZE - marginX),
        maxY: top + Math.max(marginY, height - SIZE - marginY),
      };
    }

    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

    function place(x, y) {
      const area = bounds();
      button.style.left = `${clamp(x, area.minX, area.maxX)}px`;
      button.style.top = `${clamp(y, area.minY, area.maxY)}px`;
    }

    function restorePosition() {
      if (drag) return;
      const area = bounds();
      if (savedPosition) {
        place(
          area.minX + savedPosition.x * (area.maxX - area.minX),
          area.minY + savedPosition.y * (area.maxY - area.minY),
        );
      } else if (activeVideo) {
        const rect = activeVideo.getBoundingClientRect();
        // Left of the video, below its midpoint: clear of the right-hand controls.
        place(Math.max(area.minX, rect.left + 24), rect.top + rect.height * 0.6);
      }
    }

    function savePosition() {
      const area = bounds();
      savedPosition = {
        x: clamp((parseFloat(button.style.left) - area.minX) / (area.maxX - area.minX || 1), 0, 1),
        y: clamp((parseFloat(button.style.top) - area.minY) / (area.maxY - area.minY || 1), 0, 1),
      };
      positionRevision++;
      options.storage.set({ [KEY]: savedPosition }).catch(() => {});
    }

    function pickVideo() {
      let best = null;
      let bestScore = 0;
      for (const video of document.querySelectorAll('#root video')) {
        if (!options.isSupported(video)) continue;
        const style = getComputedStyle(video);
        if (style.display === 'none' || style.visibility === 'hidden') continue;
        const rect = video.getBoundingClientRect();
        const width = Math.max(0, Math.min(rect.right, innerWidth) - Math.max(rect.left, 0));
        const height = Math.max(0, Math.min(rect.bottom, innerHeight) - Math.max(rect.top, 0));
        const score = width * height * (video.paused ? 1 : 1.25);
        if (width >= SIZE && height >= SIZE && score > bestScore) {
          best = video;
          bestScore = score;
        }
      }
      return best;
    }

    function sync() {
      if (disposed) return;
      const fullscreen = document.fullscreenElement;
      const parent = fullscreen || document.documentElement;
      // Native video fullscreen cannot display HTML overlay controls.
      if (parent.tagName !== 'VIDEO' && button.parentNode !== parent) parent.append(button);
      for (const duplicate of document.querySelectorAll('.douyin-addon-download-button')) {
        if (duplicate !== button) duplicate.remove();
      }
      const nextVideo = pickVideo();
      if (drag && activeVideo !== nextVideo) finishDrag();
      const changed = nextVideo !== activeVideo;
      activeVideo = nextVideo;
      button.hidden = !activeVideo || parent.tagName === 'VIDEO';
      const signature = activeVideo ? `${location.href}|${activeVideo.currentSrc}` : '';
      if (activeVideo && (changed || signature !== activeSignature)) {
        options.prefetch(activeVideo).catch(() => {});
      }
      activeSignature = signature;
      restorePosition();
    }

    function scheduleSync() {
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0;
        sync();
      });
    }

    function finishDrag() {
      if (!drag) return;
      const { pointerId, moved } = drag;
      drag = null;
      button.classList.remove('is-dragging');
      if (button.hasPointerCapture(pointerId)) button.releasePointerCapture(pointerId);
      if (moved) {
        suppressClickUntil = performance.now() + 400;
        savePosition();
      }
    }

    function onPointerDown(event) {
      if (event.button !== 0 || !event.isPrimary || drag) return;
      const rect = button.getBoundingClientRect();
      suppressClickUntil = 0;
      drag = {
        pointerId: event.pointerId,
        x: event.clientX, y: event.clientY,
        left: rect.left, top: rect.top,
        moved: false,
      };
      button.setPointerCapture(event.pointerId);
      event.stopPropagation();
    }

    function onPointerMove(event) {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      drag.moved = true;
      button.classList.add('is-dragging');
      place(drag.left + dx, drag.top + dy);
      event.preventDefault();
      event.stopPropagation();
    }

    function onPointerUp(event) {
      if (!drag || event.pointerId !== drag.pointerId) return;
      event.stopPropagation();
      finishDrag();
    }

    function onClick(event) {
      event.preventDefault();
      event.stopPropagation();
      if (event.detail !== 0 && performance.now() < suppressClickUntil) return;
      options.download(pickVideo());
    }

    button.addEventListener('pointerdown', onPointerDown);
    button.addEventListener('pointermove', onPointerMove);
    button.addEventListener('pointerup', onPointerUp);
    button.addEventListener('pointercancel', onPointerUp);
    button.addEventListener('lostpointercapture', finishDrag);
    button.addEventListener('click', onClick, true);
    window.addEventListener('resize', scheduleSync);
    window.addEventListener('scroll', scheduleSync, true);
    window.visualViewport?.addEventListener('resize', scheduleSync);
    window.visualViewport?.addEventListener('scroll', scheduleSync);
    document.addEventListener('fullscreenchange', scheduleSync);

    options.storage.get(KEY).then((data) => {
      const position = data[KEY];
      if (!disposed && !positionRevision && !drag && position &&
          Number.isFinite(position.x) && Number.isFinite(position.y)) {
        savedPosition = { x: clamp(position.x, 0, 1), y: clamp(position.y, 0, 1) };
        restorePosition();
      }
    }).catch(() => {});

    globalThis.__douyinFloatingButton = {
      dispose() {
        disposed = true;
        cancelAnimationFrame(frame);
        window.removeEventListener('resize', scheduleSync);
        window.removeEventListener('scroll', scheduleSync, true);
        window.visualViewport?.removeEventListener('resize', scheduleSync);
        window.visualViewport?.removeEventListener('scroll', scheduleSync);
        document.removeEventListener('fullscreenchange', scheduleSync);
        button.remove();
      },
    };
    sync();
    return sync;
  };
})();
