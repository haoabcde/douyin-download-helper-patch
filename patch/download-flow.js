(() => {
  const messages = {
    missingVideo: '未识别到当前视频，等视频加载后再试。',
    pageUnavailable: '下载助手未连上当前页面，请刷新后再试。',
    timeout: '解析超时，请稍后重试。',
    network: '网络请求失败，请检查连接后重试。',
    unavailable: '抖音未返回可下载的视频信息。',
    expired: '视频下载链接已失效，请重新点击下载。',
    incomplete: '视频信息不完整，暂时无法下载。',
    refused: '抖音拒绝了视频信息请求。',
    mediaRefused: '视频服务器拒绝了文件下载。',
    browser: 'Chrome 未能启动下载，请查看下载记录后再试。',
    ambiguous: '未收到 Chrome 的下载状态，请先查看下载记录。',
    interrupted: 'Chrome 下载中断，请查看下载记录或重试。',
    noSpace: '磁盘空间不足，请释放空间后再试。',
    blocked: 'Chrome 阻止了这次下载，请查看下载记录。',
    canceled: '下载已取消。',
  };
  const retryable = new Set(['timeout', 'network', 'expired', 'unavailable']);
  const failed = (code) => Object.assign(new Error(messages[code]), { code });

  function withTimeout(work, ms, code) {
    let timer;
    return Promise.race([
      work,
      new Promise((_, reject) => { timer = setTimeout(() => reject(failed(code)), ms); }),
    ]).finally(() => clearTimeout(timer));
  }

  globalThis.createDouyinDownload = ({ getVideoId, getDetailUrl }) => {
    const jobs = new Map();
    const replies = new Map();
    const region = document.createElement('div');
    region.className = 'douyin-video-downloader-snackbar-area';
    region.setAttribute('aria-live', 'polite');

    function show(job, text, status = 'working') {
      const container = document.fullscreenElement || document.documentElement;
      if (region.parentElement !== container) container.append(region);
      job.notice ??= document.createElement('div');
      job.notice.className = `douyin-video-downloader-snackbar is-${status}`;
      job.notice.textContent = text;
      if (!job.notice.isConnected) region.append(job.notice);
      if (status !== 'working') setTimeout(() => job.notice.remove(), status === 'error' ? 6500 : 3500);
    }

    window.addEventListener('message', (event) => {
      if (event.source !== window || event.origin !== location.origin || event.data?.type !== 'DouyinDetailResult') return;
      replies.get(event.data.requestId)?.(event.data);
    });

    function requestDetail(job, url, fresh) {
      const requestId = crypto.randomUUID();
      return withTimeout(new Promise((resolve, reject) => {
        replies.set(requestId, (result) => {
          if (!result.detail) return reject(failed(messages[result.error] ? result.error : 'unavailable'));
          if (result.detail.aweme_id !== job.videoId) return reject(failed('incomplete'));
          resolve({ detail: result.detail, source: result.source });
        });
        window.postMessage({ type: 'DouyinGetDetail', requestId, url, fresh, observedAfter: job.observedAfter }, location.origin);
      }), 9500, 'timeout').finally(() => replies.delete(requestId));
    }

    function finish(job, text, status) {
      if (jobs.get(job.videoId) === job) jobs.delete(job.videoId);
      show(job, text, status);
    }

    async function run(job) {
      job.attemptId = crypto.randomUUID();
      const attemptId = job.attemptId;
      show(job, job.retried ? '正在重新解析视频…' : '正在解析视频…');
      try {
        let url;
        try {
          url = await withTimeout(getDetailUrl(job.videoId), 3500, 'timeout');
        } catch (error) {
          throw error.code ? error : failed('pageUnavailable');
        }
        if (!url) throw failed('pageUnavailable');
        const { detail, source } = await requestDetail(job, url, job.retried);
        const result = await withTimeout(chrome.runtime.sendMessage({
          type: 'DouyinStartDownload', attemptId, videoId: job.videoId, detail, source,
        }), 12000, 'ambiguous');
        if (jobs.get(job.videoId) !== job || job.attemptId !== attemptId) return;
        if (result?.state === 'existing') return finish(job, '该视频正在 Chrome 中下载。', 'done');
        if (result?.state !== 'started') throw failed(messages[result?.error] ? result.error : 'browser');
        show(job, '已开始下载');
      } catch (error) {
        if (jobs.get(job.videoId) !== job || job.attemptId !== attemptId) return;
        recover(job, error.code || 'browser');
      }
    }

    function recover(job, code) {
      if (!job.retried && retryable.has(code)) {
        job.retried = true;
        if (code === 'expired') job.observedAfter = Date.now();
        run(job);
      } else {
        finish(job, messages[code] || messages.interrupted, 'error');
      }
    }

    chrome.runtime.onMessage.addListener((message) => {
      if (message.type !== 'DouyinDownloadResult') return;
      const job = jobs.get(message.videoId);
      if (!job || job.attemptId !== message.attemptId) return;
      if (message.state === 'complete') finish(job, '视频下载完成', 'done');
      else if (message.state === 'interrupted') recover(job, message.error);
    });

    return (video) => {
      const videoId = video && getVideoId(video);
      if (!videoId || !/^\d{15,25}$/.test(videoId)) return show({}, messages.missingVideo, 'error');
      if (jobs.has(videoId)) return;
      const job = { videoId, retried: false };
      jobs.set(videoId, job);
      run(job);
    };
  };
})();
