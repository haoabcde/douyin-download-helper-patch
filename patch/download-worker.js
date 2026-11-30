(() => {
  const pending = new Set();
  const settling = new Set();
  const session = chrome.storage.session;
  const recordKey = (id) => `douyinJob:${id}`;
  const lockKey = (tabId, videoId) => `douyinActive:${tabId}:${videoId}`;

  function interruptCode(reason) {
    if (reason === 'USER_CANCELED') return 'canceled';
    if (reason === 'FILE_NO_SPACE') return 'noSpace';
    if (['FILE_BLOCKED', 'FILE_VIRUS_INFECTED', 'FILE_SECURITY_CHECK_FAILED'].includes(reason)) return 'blocked';
    if (['SERVER_FORBIDDEN', 'SERVER_UNAUTHORIZED', 'SERVER_CERT_PROBLEM'].includes(reason)) return 'mediaRefused';
    if (reason === 'SERVER_BAD_CONTENT') return 'expired';
    if (['NETWORK_FAILED', 'NETWORK_TIMEOUT', 'NETWORK_DISCONNECTED', 'NETWORK_SERVER_DOWN', 'SERVER_UNREACHABLE'].includes(reason)) return 'network';
    return 'interrupted';
  }

  async function settle(id, state, reason) {
    const key = recordKey(id);
    const job = (await session.get(key))[key];
    if (!job) return;
    if (settling.has(id)) return;
    settling.add(id);
    try {
      const lock = lockKey(job.tabId, job.videoId);
      const latest = await session.get([key, lock]);
      if (!latest[key]) return;
      await session.remove(latest[lock] === id ? [key, lock] : [key]);
      await chrome.tabs.sendMessage(job.tabId, {
        type: 'DouyinDownloadResult', state, error: interruptCode(reason),
        videoId: job.videoId, attemptId: job.attemptId,
      }, { documentId: job.documentId }).catch(() => {});
    } finally {
      settling.delete(id);
    }
  }

  function inspectDownload(id) {
    return chrome.downloads.search({ id }).then(([item]) => {
      if (!item) return settle(id, 'interrupted');
      if (item.state !== 'in_progress') return settle(id, item.state, item.error);
    });
  }

  chrome.downloads.onChanged.addListener(({ id, state, error }) => {
    if (state?.current && state.current !== 'in_progress') {
      settle(id, state.current, error?.current).catch(console.error);
    }
  });
  chrome.downloads.onErased.addListener((id) => settle(id, 'interrupted').catch(console.error));

  function isAllowedMediaUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password &&
        /(^|\.)(douyin\.com|douyinvod\.com)$/.test(url.hostname);
    } catch {
      return false;
    }
  }

  globalThis.registerDouyinDownloadWorker = ({ prepare, start }) => {
    async function begin(message, sender) {
      const { attemptId, videoId, detail } = message;
      if (!sender.tab?.id || sender.frameId !== 0 || !sender.documentId ||
          !/^https:\/\/([\w-]+\.)*douyin\.com\//.test(sender.url || '') ||
          typeof attemptId !== 'string' || !/^\d{15,25}$/.test(videoId) || detail?.aweme_id !== videoId) {
        return { error: 'incomplete' };
      }
      const tabId = sender.tab.id;
      const lock = lockKey(tabId, videoId);
      if (pending.has(lock)) return { state: 'existing' };
      pending.add(lock);
      try {
        const previous = (await session.get(lock))[lock];
        if (Number.isInteger(previous)) {
          const [item] = await chrome.downloads.search({ id: previous });
          if (item?.state === 'in_progress') return { state: 'existing' };
          const previousKey = recordKey(previous);
          const previousJob = (await session.get(previousKey))[previousKey];
          if (previousJob) await settle(previous, item?.state || 'interrupted', item?.error);
        }
        let file;
        try {
          file = await prepare(detail, message.source);
        } catch {
          return { error: 'incomplete' };
        }
        if (!isAllowedMediaUrl(file?.url)) return { error: 'incomplete' };
        let id;
        try {
          id = await start(file);
        } catch {
          return { error: 'browser' };
        }
        if (!Number.isInteger(id)) return { error: 'browser' };
        await session.set({
          [recordKey(id)]: { tabId, videoId, attemptId, documentId: sender.documentId },
          [lock]: id,
        });
        // A small file or a failing request can finish before its record is stored.
        inspectDownload(id).catch(console.error);
        return { state: 'started' };
      } finally {
        pending.delete(lock);
      }
    }

    chrome.runtime.onMessage.addListener((message, sender, reply) => {
      if (message.type !== 'DouyinStartDownload') return;
      begin(message, sender).then(reply, () => reply({ error: 'ambiguous' }));
      return true;
    });
  };
})();
