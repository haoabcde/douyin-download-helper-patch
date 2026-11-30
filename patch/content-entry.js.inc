
const getDetailUrl = (videoId) => c({ type: l.REQUEST_VIDEO_DETAIL_URL, data: { vid: videoId } });
function currentVideoId(video) {
  const tagged = video.closest('[data-e2e-vid]')?.dataset.e2eVid;
  const modal = new URLSearchParams(location.search).get('modal_id');
  return [tagged, modal, o(video)].find((value) => /^\d{15,25}$/.test(value || ''));
}
const download = globalThis.createDouyinDownload({ getVideoId: currentVideoId, getDetailUrl });
const sync = globalThis.__douyinCreateFloatingButton({
  icon: i,
  storage: a.storage.local,
  download,
  async prefetch(video) {
    const id = currentVideoId(video);
    if (!id) return;
    const url = await getDetailUrl(id);
    if (url) window.postMessage({ type: l.REQUEST_PREFETCH_VIDEO_DETAIL, data: { url } }, location.origin);
  },
  isSupported(video) {
    const parent = video.parentElement;
    if (!parent || m(parent, "[data-e2e='feed-live']")) return false;
    const link = m(parent, 'a')?.getAttribute('href');
    return !link?.includes('live') && !['live', 'vs', 'lvdetail'].includes(A());
  },
});
setInterval(sync, 500);
})()})();
