(() => {
  const pending = new Map();
  const cache = new Map();
  const pageDetails = new Map();
  const TIMEOUT = 8000;
  const CACHE_AGE = 60000;
  const nativeFetch = window.fetch;

  function parseUrl(value) {
    try {
      const url = new URL(value);
      const videoId = url.searchParams.get('aweme_id');
      if (url.origin === 'https://www.douyin.com' && url.pathname === '/aweme/v1/web/aweme/detail/' &&
          /^\d{15,25}$/.test(videoId)) return url;
    } catch {}
    return null;
  }

  function parsedDetail(data, videoId) {
    const detail = data?.aweme_detail;
    if (data?.status_code === 0 && detail?.aweme_id === videoId && detail?.video?.bit_rate?.length > 0) return detail;
  }

  function rememberPageDetail(url, data) {
    const videoId = url.searchParams.get('aweme_id');
    const detail = parsedDetail(data, videoId);
    if (!detail) return;
    if (pageDetails.size >= 30) pageDetails.delete(pageDetails.keys().next().value);
    pageDetails.set(videoId, { detail, saved: Date.now() });
  }

  // Keep a small in-memory copy of matching detail responses the public player
  // has already received. No extra request is made to collect this fallback.
  window.fetch = function (...args) {
    const response = Reflect.apply(nativeFetch, this, args);
    response.then(result => {
      const url = parseUrl(result.url);
      if (url && result.ok) return result.clone().json().then(data => rememberPageDetail(url, data));
    }).catch(() => {});
    return response;
  };

  const xhrSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (...args) {
    this.addEventListener('load', () => {
      const url = parseUrl(this.responseURL);
      if (!url || this.status !== 200) return;
      try {
        if (this.responseType === 'json') rememberPageDetail(url, this.response);
        else if (!this.responseType || this.responseType === 'text') rememberPageDetail(url, JSON.parse(this.responseText));
      } catch {}
    }, { once: true });
    return Reflect.apply(xhrSend, this, args);
  };

  async function fetchDetail(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT);
    try {
      const response = await Reflect.apply(nativeFetch, window, [url, { method: 'GET', signal: controller.signal }]);
      if ([401, 403, 429].includes(response.status)) return { error: 'refused' };
      if (response.status >= 500) return { error: 'network' };
      if (!response.ok) return { error: 'unavailable' };
      const data = await response.json();
      const detail = parsedDetail(data, url.searchParams.get('aweme_id'));
      if (detail) return { detail };
      if (data?.aweme_detail?.aweme_id) return { error: 'incomplete' };
      return { error: 'unavailable' };
    } catch (error) {
      return { error: controller.signal.aborted ? 'timeout' : error.name === 'SyntaxError' ? 'unavailable' : 'network' };
    } finally {
      clearTimeout(timer);
    }
  }

  function getDetail(value, fresh) {
    const url = parseUrl(value);
    if (!url) return Promise.resolve({ error: 'unavailable' });
    const key = url.href;
    const entry = cache.get(key);
    if (!fresh && entry && Date.now() - entry.saved < CACHE_AGE) return Promise.resolve(entry.result);
    if (fresh && entry) cache.delete(key);
    if (!fresh && pending.has(key)) return pending.get(key);
    const work = fetchDetail(url).then(result => {
      // A superseded prefetch must not replace a newer result.
      if (pending.get(key) === work) {
        pending.delete(key);
        if (result.detail) {
          if (cache.size >= 30) cache.delete(cache.keys().next().value);
          cache.set(key, { result, saved: Date.now() });
        }
      }
      return result;
    });
    pending.set(key, work);
    return work;
  }

  window.addEventListener('message', async (event) => {
    if (event.source !== window || event.origin !== location.origin) return;
    const message = event.data;
    if (message?.type === 'RequestPrefetchVideoDetail') {
      await getDetail(message.data?.url, false);
    } else if (message?.type === 'DouyinGetDetail' && typeof message.requestId === 'string') {
      const videoId = parseUrl(message.url)?.searchParams.get('aweme_id');
      const fromPage = pageDetails.get(videoId);
      const usable = fromPage && Date.now() - fromPage.saved < CACHE_AGE && fromPage.saved > (message.observedAfter || 0);
      const result = usable ? { detail: fromPage.detail, source: 'player' } : await getDetail(message.url, message.fresh === true);
      window.postMessage({ type: 'DouyinDetailResult', requestId: message.requestId, ...result }, location.origin);
    }
  });
})();
