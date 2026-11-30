
globalThis.registerDouyinDownloadWorker({
  async prepare(detail, source) {
    await optionsReady;
    detail.video.bit_rate = detail.video.bit_rate.filter(item =>
      Array.isArray(item?.play_addr?.url_list) && item.play_addr.url_list.some(url => typeof url === 'string' && url.length)
    );
    for (const item of detail.video.bit_rate) {
      item.gear_name = String(item.gear_name ?? '').match(/\d{2,}/)?.[0] ?? String(item.play_addr.height ?? '');
    }
    if (!detail.video.bit_rate.length) return null;
    R(detail);
    const file = M(detail);
    if (source === 'player') {
      const directMedia = detail.video.bit_rate[0].play_addr.url_list.find(url =>
        typeof url === 'string' && /^https:\/\/([\w-]+\.)*douyinvod\.com\//.test(url)
      );
      if (directMedia) file.url = directMedia;
    }
    return file;
  },
  start: V,
});
