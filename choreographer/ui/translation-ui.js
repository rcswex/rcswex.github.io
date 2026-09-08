(function (root) {
  'use strict';
  const runtimes = new WeakMap();
  const id = () => 'tr-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  function stateFor(ctx) {
    const projectId = ctx.getProject().project_id;
    if (runtimes.has(ctx) && runtimes.get(ctx).projectId !== projectId) reset(ctx);
    if (!runtimes.has(ctx)) runtimes.set(ctx, {projectId, sourceText: ctx.legacy.transText || '', target: 'TEXT_TO_SCORE', context: '', frames: [], reviewedFrames: new Map(), media: null, mediaUrl: null, sourceId: null, sourceFile: null, epoch: 0, controller: null, results: [], lexical: null, status: '', interval: 1000, clipStart: 0, clipEnd: null, linkedSources: new Map(), reviewEpoch: 0, reviewController: null});
    return runtimes.get(ctx);
  }
  function node(tag, text, parent) {
    const el = document.createElement(tag); if (text != null) el.textContent = text;
    if (parent) parent.appendChild(el); return el;
  }
  function button(text, parent, action) { const el = node('button', text, parent); el.type = 'button'; el.onclick = action; return el; }
  function stop(runtime) { runtime.epoch++; if (runtime.controller) runtime.controller.abort(); runtime.controller = null; }
  function hasConfirmedVisualEvents(ctx) { const workspace = ctx.legacy.translationWorkspace || {}, timeline = (Array.isArray(workspace.visualTimelines) ? workspace.visualTimelines : []).find(item => item?.timeline_id === workspace.activeVisualTimelineId); return Array.isArray(timeline?.events) && timeline.events.some(event => event?.lifecycle === 'ACTIVE' && event.boundary_status === 'HUMAN_CONFIRMED'); }
  function invalidate(ctx) {
    const runtime = runtimes.get(ctx); if (!runtime) return;
    stopReview(runtime);
    stop(runtime); runtime.results = []; runtime.lexical = null; runtime.direct = null;
    if (runtime.view) {
      runtime.view.output.replaceChildren(); runtime.view.generateButton.disabled = runtime.target === 'LEXICAL'; runtime.view.cancelButton.disabled = true;
      if (runtime.view.visualScoreButton) runtime.view.visualScoreButton.disabled = !hasConfirmedVisualEvents(ctx);
      status(runtime, runtime.view.statusLine, '作品或设置已改变，旧结果已失效');
    }
  }
  function reset(ctx) {
    const runtime = runtimes.get(ctx); if (!runtime) return;
    invalidate(ctx);
    if (runtime.media) { runtime.media.pause(); runtime.media.removeAttribute('src'); runtime.media.load(); }
    if (runtime.mediaUrl) URL.revokeObjectURL(runtime.mediaUrl);
    stopReview(runtime);
    for (const entry of runtime.linkedSources.values()) releaseSource(entry);
    runtime.linkedSources.clear();
    runtime.reviewedFrames.clear();
    runtime.frames = []; runtime.sourceFile = null; runtime.sourceId = null; runtime.media = null; runtime.mediaUrl = null;
    if (runtime.view) runtime.view.panel.replaceChildren();
    runtimes.delete(ctx);
  }
  function envFor(ctx) { const assets=root.TriAxisTranslationAssets;return {core: ctx.core, profiles: ctx.profiles, dictionary: ctx.lexicon, objects: ctx.legacy.scoreObjs || [], chainRegistry: assets?.chainRegistry || ctx.lexicon.chains, versions: assets?.versions || {}, translation:root.TriAxisTranslation, visualEvents:root.TriAxisVisualEvents}; }
  function signature(runtime, ctx) {
    const config = ctx.apiConfig();
    // This in-memory comparison is never exported or saved; credential changes invalidate requests.
    return JSON.stringify({source: runtime.sourceText, target: runtime.target, context: runtime.context, frames: runtime.frames.map(frame => frame.id), project: ctx.getProject(), config});
  }
  function status(runtime, element, text) { runtime.status = text; if (element) element.textContent = text; }
  async function fileHash(file) {
    if (!root.crypto?.subtle) throw new Error('当前环境不能核对媒体指纹，请在本机服务或HTTPS环境打开');
    const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    return 'sha256:' + [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('');
  }
  async function frameHash(dataUrl) {
    const bytes = Uint8Array.from(atob(dataUrl.split(',')[1]), char => char.charCodeAt(0));
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return 'sha256:' + [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('');
  }
  function raster(source, width, height) {
    const scale = Math.min(1, 960 / Math.max(width, height));
    const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale));
    canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
    let comparisonRaster = null;
    const small = document.createElement('canvas'); const smallScale = Math.min(1, 64 / Math.max(width, height));
    small.width = Math.max(1, Math.round(width * smallScale)); small.height = Math.max(1, Math.round(height * smallScale));
    const smallContext = small.getContext('2d', {willReadFrequently: true});
    if (typeof smallContext?.getImageData === 'function') {
      smallContext.drawImage(source, 0, 0, small.width, small.height);
      comparisonRaster = {width: small.width, height: small.height, channels: 4, data: smallContext.getImageData(0, 0, small.width, small.height).data};
    }
    return {dataUrl: canvas.toDataURL('image/jpeg', 0.82), width: canvas.width, height: canvas.height, comparisonRaster};
  }
  async function imageFrame(file, index, sourceId) {
    const bitmap = await createImageBitmap(file);
    try { const pixels = raster(bitmap, bitmap.width, bitmap.height); return {...pixels, frameSha256: await frameHash(pixels.dataUrl), id: 'image-' + index + '-' + sourceId.slice(-10), sourceId, filename: file.name, sourceSize: file.size, sourceMime: file.type, timeMs: null, requestedTimeMs: null, timestampKind: 'STILL_IMAGE'}; }
    finally { bitmap.close(); }
  }
  function mediaEvent(media, name, timeout = 15000, signal) {
    return new Promise((resolve, reject) => {
      const clear = () => { clearTimeout(timer); media.removeEventListener(name, done); media.removeEventListener('error', fail); signal?.removeEventListener('abort', abort); };
      const done = () => { clear(); resolve(); }, fail = () => { clear(); reject(new Error('媒体解码失败')); }, abort = () => { clear(); reject(new Error('已取消')); };
      const timer = setTimeout(() => { clear(); reject(new Error('媒体读取超时')); }, timeout);
      media.addEventListener(name, done, {once: true}); media.addEventListener('error', fail, {once: true}); signal?.addEventListener('abort', abort, {once: true});
      if (signal?.aborted) abort();
    });
  }
  async function sampleVideoFrame(video, target, runtime, signal) {
    if (signal?.aborted) throw new Error('已取消');
    const sourceId = runtime.sourceId, sourceFile = runtime.sourceFile;
    let callbackId = null, finishFrame, frameTimer, abortWait, active = true;
    const metadataPromise = new Promise(resolve => { finishFrame = resolve; });
    try {
      if (typeof video.requestVideoFrameCallback === 'function') callbackId = video.requestVideoFrameCallback((now, metadata) => {
        if (active && !signal?.aborted) finishFrame({metadata, pixels: raster(video, video.videoWidth, video.videoHeight)});
      });
      const seeking = mediaEvent(video, 'seeked', 15000, signal);
      video.currentTime = Math.min(target, Math.max(0, video.duration - 0.00001));
      await seeking;
      let presented = null;
      if (callbackId !== null) {
        const interrupted = new Promise((resolve, reject) => {
          frameTimer = setTimeout(() => resolve(null), 700);
          abortWait = () => reject(new Error('已取消'));
          signal?.addEventListener('abort', abortWait, {once: true});
          if (signal?.aborted) abortWait();
        });
        presented = await Promise.race([metadataPromise, interrupted]);
      }
      if (signal?.aborted) throw new Error('已取消');
      const actual = presented && Number.isFinite(presented.metadata.mediaTime) ? presented.metadata.mediaTime * 1000 : null;
      const pixels = presented ? presented.pixels : raster(video, video.videoWidth, video.videoHeight);
      return {...pixels, frameSha256: await frameHash(pixels.dataUrl), id: 'frame-' + id(), sourceId, filename: sourceFile.name, sourceSize: sourceFile.size, sourceMime: sourceFile.type, requestedTimeMs: target * 1000, timeMs: actual, timestampKind: actual === null ? 'UNVERIFIED_SEEK_TIME' : 'DECODED_PRESENTATION_TIME'};
    } finally {
      active = false; clearTimeout(frameTimer);
      if (abortWait) signal?.removeEventListener('abort', abortWait);
      if (callbackId !== null) video.cancelVideoFrameCallback(callbackId);
    }
  }
  function stopReview(runtime) {
    runtime.reviewEpoch++;
    if (runtime.reviewCancel) runtime.reviewCancel.disabled = true;
    runtime.reviewCancel = null;
    runtime.reviewController?.abort(); runtime.reviewController = null;
  }
  function releaseSource(entry) {
    if (entry.media) { entry.media.pause(); entry.media.removeAttribute('src'); entry.media.load(); }
    if (entry.url) URL.revokeObjectURL(entry.url);
  }
  function mountProvenance(panel, ctx, runtime) {
    const P = root.TriAxisMediaProvenance;
    if (!P) return;
    const project = ctx.getProject(), registry = P.collect(project);
    const registeredFrameIds = new Set(registry.frames.map(frame => frame.ref.id));
    for (const frameId of runtime.reviewedFrames.keys()) if (!registeredFrameIds.has(frameId)) runtime.reviewedFrames.delete(frameId);
    const retained = new Set(registry.sources.map(source => source.key));
    for (const [key, entry] of runtime.linkedSources) if (!retained.has(key)) {
      releaseSource(entry); runtime.linkedSources.delete(key);
    }
    const details = node('details', null, panel); details.className = 'v2-settings';
    details.open = !!runtime.provenanceOpen;
    node('summary', '舞谱来源' + (registry.sources.length ? ' · ' + registry.sources.length + ' 份媒体' : ''), details);
    details.ontoggle = () => { runtime.provenanceOpen = details.open; };
    if (!registry.sources.length) { node('p', '当前舞谱没有视觉来源记录。', details); return; }
    node('p', '重新选择原媒体即可回查；此处只在本机读取。', details).className = 'compactnote';
    registry.sources.forEach(source => {
      const row = node('section', null, details); row.style.cssText = 'border-top:1px solid var(--line,#444);padding:10px 0';
      const label = source.filenames.join('、') || '未命名媒体';
      node('strong', label, row);
      const summary = node('p', '', row); summary.className = 'compactnote';
      const tools = node('div', null, row); tools.className = 'chtools';
      const pickerLabel = node('label', '重新关联原媒体 ', tools), picker = node('input', null, pickerLabel);
      picker.type = 'file'; picker.accept = 'image/png,image/jpeg,image/webp,video/*'; picker.setAttribute('aria-label', '重新关联原媒体 ' + label);
      picker.disabled = source.status !== 'VERIFIABLE';
      const cancel = button('取消读取', tools, () => {
        if (runtime.reviewCancel !== cancel) { cancel.disabled = true; return; }
        stopReview(runtime); summary.textContent = '已取消；来源记录未改变';
      });
      cancel.disabled = true;
      const host = node('div', null, row), image = node('img', null, host); image.hidden = true; image.alt = '重新读取的来源帧'; image.style.cssText = 'max-width:100%;max-height:300px';
      const location = node('div', null, row); location.className = 'chtools';
      const frameButtons = node('div', null, row); frameButtons.className = 'chtools';
      const linked = () => runtime.linkedSources.get(source.key);
      const controls = [];
      function refreshLink() {
        const entry = linked();
        summary.textContent = entry ? '原文件指纹已核对 · 选择来源帧回看' : source.status === 'CONFLICT' ? '来源记录存在冲突，不能自动关联' : source.status === 'UNVERIFIABLE' ? '旧记录缺少可核对的文件指纹，保留来源摘要' : '原媒体未关联';
        controls.forEach(({element, frame}) => { element.disabled = !entry || frame.status === 'CONFLICT'; });
      }
      picker.onchange = async () => {
        const file = picker.files?.[0]; if (!file) return;
        stopReview(runtime); const epoch = runtime.reviewEpoch, controller = new AbortController(); runtime.reviewController = controller;
        let pending = null; runtime.reviewCancel = cancel; cancel.disabled = false; summary.textContent = '正在核对原文件…';
        try {
          if (file.size > 300 * 1024 * 1024) throw new Error('单个文件不能超过300MB');
          const sourceId = await fileHash(file); if (epoch !== runtime.reviewEpoch) return;
          const match = P.matchSource(source.sourceId, sourceId);
          if (!match.ok) throw new Error('这不是记录中的原媒体，未替换已有来源');
          const isVideo = file.type.startsWith('video/');
          if (!isVideo && !/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('媒体类型不受支持');
          pending = {file, sourceId, media: null, url: null};
          if (isVideo) {
            const video = document.createElement('video'); video.controls = true; video.preload = 'auto'; video.muted = true; video.playsInline = true; video.style.cssText = 'max-width:100%;max-height:300px';
            pending.media = video; pending.url = URL.createObjectURL(file);
            const loaded = mediaEvent(video, 'loadedmetadata', 15000, controller.signal); video.src = pending.url; await loaded;
            if (!Number.isFinite(video.duration) || video.duration <= 0) throw new Error('无法读取原视频时长');
          }
          if (epoch !== runtime.reviewEpoch) return;
          const previous = linked(); if (previous) releaseSource(previous);
          runtime.linkedSources.set(source.key, pending); pending = null;
          host.replaceChildren(image); image.hidden = true; location.replaceChildren();
          refreshLink();
        } catch (error) { if (epoch === runtime.reviewEpoch) summary.textContent = error.message; }
        finally { if (pending) releaseSource(pending); if (epoch === runtime.reviewEpoch) { runtime.reviewController = null; runtime.reviewCancel = null; cancel.disabled = true; } picker.value = ''; }
      };
      source.frames.forEach(frame => {
        const ref = frame.ref;
        const caption = ref.timestamp_kind === 'STILL_IMAGE' ? '图像' : Number.isFinite(ref.time_ms) ? (ref.time_ms / 1000).toFixed(3) + ' s' : '时间未核实';
        const view = button(caption + (frame.status === 'CONFLICT' ? ' · 记录冲突' : ''), frameButtons, async () => {
          const entry = linked(); if (!entry || frame.status === 'CONFLICT') return;
          stopReview(runtime); const epoch = runtime.reviewEpoch, controller = new AbortController(); runtime.reviewController = controller; runtime.reviewCancel = cancel; cancel.disabled = false;
          summary.textContent = '正在读取来源帧…'; image.hidden = true; location.replaceChildren();
          try {
            let decoded;
            if (ref.timestamp_kind === 'STILL_IMAGE') {
              if (entry.media) throw new Error('登记的是图像，原文件解码类型不符');
              decoded = await imageFrame(entry.file, 0, entry.sourceId);
            } else {
              if (!entry.media) throw new Error('登记的是视频帧，原文件解码类型不符');
              const time = Number.isFinite(ref.time_ms) ? ref.time_ms : ref.requested_time_ms;
              if (!Number.isFinite(time) || time < 0 || time >= entry.media.duration * 1000) throw new Error('来源位置缺失或超出视频范围，不能自动定位');
              if (entry.media.parentElement !== host) host.appendChild(entry.media);
              decoded = await sampleVideoFrame(entry.media, time / 1000, {sourceId: entry.sourceId, sourceFile: entry.file}, controller.signal);
            }
            if (epoch !== runtime.reviewEpoch) return;
            const comparison = P.compareFrame(ref, decoded);
            image.src = decoded.dataUrl; image.hidden = false;
            summary.textContent = (comparison.ok ? '已回查 · ' : '需核实 · ') + comparison.reason;
            if (comparison.ok && comparison.frameHashStatus === 'MATCH' && (ref.timestamp_kind === 'STILL_IMAGE' || decoded.timeMs === ref.time_ms)) {
              runtime.reviewedFrames.set(ref.id, {...decoded, id: ref.id, requestedTimeMs: ref.requested_time_ms, filename: ref.filename || decoded.filename});
              summary.textContent += ' · 本会话可用于已确认事件的候选生成';
            } else runtime.reviewedFrames.delete(ref.id);
            for (const unit of frame.unitRefs) {
              const text = unit.timelineId ? unit.eventId ? '打开事件稿 · ' + unit.eventId : '打开事件稿 · 来源材料' : unit.draft ? '来源在末尾草稿' : '定位第' + (unit.sentenceIndex + 1) + '句 · 单元' + (unit.unitIndex + 1);
              const jump = button(text, location, () => {
                if (unit.timelineId) { runtime.target='VISUAL_TO_SCORE';ctx.openVisualTimeline?.(unit.timelineId);return; }
                const current = ctx.getProject();
                const sentence = current.score.sentences.find(sentence => sentence.id === unit.sentenceId && sentence.units.some(token => token.id === unit.unitId));
                if (!sentence) { summary.textContent = '对应舞谱已改变，请重新打开来源区'; return; }
                ctx.selectSentence(sentence.id);
              });
              jump.disabled = unit.draft && !unit.timelineId;
            }
          } catch (error) { if (epoch === runtime.reviewEpoch) summary.textContent = error.message; }
          finally { if (epoch === runtime.reviewEpoch) { runtime.reviewController = null; runtime.reviewCancel = null; cancel.disabled = true; } }
        });
        view.title = ref.id || '来源帧'; controls.push({element: view, frame});
      });
      refreshLink();
    });
  }
  async function copy(text, ctx) { try { await navigator.clipboard.writeText(text); ctx.notify('已复制'); } catch (_) { ctx.notify('复制未完成，请选择文字手动复制', true); } }
  function download(text, filename) {
    const url = URL.createObjectURL(new Blob([text], {type: 'application/json;charset=utf-8'})), link = document.createElement('a');
    link.href = url; link.download = filename; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function mount(el, ctx) {
    const T = root.TriAxisTranslation;
    if (!T) throw new Error('翻译核心未加载');
    const runtime = stateFor(ctx); stop(runtime); stopReview(runtime);
    if (ctx.legacy.transText && ctx.legacy.transText !== runtime.lastLegacyText) runtime.sourceText = ctx.legacy.transText;
    runtime.lastLegacyText = ctx.legacy.transText || '';
    el.replaceChildren();
    const panel = node('div', null, el); panel.className = 'panel';
    const heading = node('h4', '翻译', panel);
    const toolbar = node('div', null, panel); toolbar.className = 'chtools';
    const modeLabel = node('label', '输入与方向 ', toolbar), mode = node('select', null, modeLabel); mode.setAttribute('aria-label', '翻译方向');
    [['LEXICAL', '字词 → 感觉链'], ['TEXT_TO_SCORE', '文字 → 舞谱'], ['SCORE_TO_TEXT', '舞谱 → 文字'], ['VISUAL_TO_SCORE', '图像／视频 → 舞谱']].forEach(([value, label]) => { const option = node('option', label, mode); option.value = value; });
    mode.value = runtime.target;
    const textArea = node('textarea', null, panel); textArea.rows = 5; textArea.value = runtime.sourceText; textArea.placeholder = '输入文字，或带入当前舞谱'; textArea.setAttribute('aria-label', '翻译输入内容');
    const mediaArea = node('div', null, panel), mediaTools = node('div', null, mediaArea); mediaTools.className = 'chtools';
    const mediaInput = node('input', null, mediaTools); mediaInput.type = 'file'; mediaInput.accept = 'image/png,image/jpeg,image/webp,video/*'; mediaInput.multiple = true; mediaInput.setAttribute('aria-label', '选择本地图像或视频');
    const mediaSummary = node('span', null, mediaTools); mediaSummary.className = 'compactnote';
    const videoHost = node('div', null, mediaArea), sampling = node('div', null, mediaArea); sampling.className = 'chtools';
    function numeric(label, value, min, step) { const holder = node('label', label + ' ', sampling), input = node('input', null, holder); input.type = 'number'; input.min = min; input.step = step; input.value = value == null ? '' : value; input.style.width = '90px'; return input; }
    const interval = numeric('间隔 ms', runtime.interval, 1, 100), clipStart = numeric('开始 s', runtime.clipStart, 0, 0.1), clipEnd = numeric('结束 s', runtime.clipEnd, 0, 0.1);
    const minimumInterval = numeric('最小间隔 ms', runtime.minimumInterval ?? 100, 1, 10);
    const differenceThreshold = numeric('帧差阈值 %', runtime.differenceThreshold == null ? null : runtime.differenceThreshold * 100, 0, 1); differenceThreshold.max = 100;
    const boundaries = node('div', null, mediaArea); boundaries.className = 'chtools';
    const frameGrid = node('div', null, mediaArea); frameGrid.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin:10px 0;max-height:340px;overflow:auto';
    const contextDetails = node('details', null, panel); contextDetails.className = 'v2-settings'; node('summary', '语境（可选）', contextDetails);
    const contextInput = node('textarea', null, contextDetails); contextInput.rows = 2; contextInput.value = runtime.context; contextInput.placeholder = '不填则只依据输入来源'; contextInput.setAttribute('aria-label', '翻译语境');
    const actions = node('div', null, panel); actions.className = 'chtools';
    const analyzeButton = button('本地检查', actions, analyzeLocal);
    const generateButton = button('生成候选（API）', actions, generate);
    const visualScoreButton = button('按已确认事件生成舞谱（API）', actions, () => generate('VISUAL_SCORE'));
    visualScoreButton.hidden = runtime.target !== 'VISUAL_TO_SCORE';
    const activeVisualTimeline = () => { const workspace = ctx.legacy.translationWorkspace || {}; return (Array.isArray(workspace.visualTimelines) ? workspace.visualTimelines : []).find(timeline => timeline.timeline_id === workspace.activeVisualTimelineId) || null; };
    visualScoreButton.disabled = !activeVisualTimeline()?.events?.some(event => event.lifecycle === 'ACTIVE' && event.boundary_status === 'HUMAN_CONFIRMED');
    const cancelButton = button('取消', actions, () => { stop(runtime); status(runtime, statusLine, '已取消；舞谱未改变'); generateButton.disabled = runtime.target === 'LEXICAL'; visualScoreButton.disabled = !hasConfirmedVisualEvents(ctx); cancelButton.disabled = true; }); cancelButton.disabled = true;
    const statusLine = node('p', runtime.status || '选择方向后开始', panel); statusLine.className = 'toolstate'; statusLine.setAttribute('role', 'status');
    const output = node('div', null, panel);
    const sharedOutputsHost = node('div', null, panel);
    mountProvenance(panel, ctx, runtime);
    const eventsHost = node('div', null, panel); eventsHost.hidden = runtime.target !== 'VISUAL_TO_SCORE';
    function renderEventWorkbench() {
      eventsHost.replaceChildren();
      if (runtime.target === 'VISUAL_TO_SCORE' && root.TriAxisVisualEventsUI) root.TriAxisVisualEventsUI.mount(eventsHost, ctx, {
        getFrames: () => runtime.frames,
        getInputMode: () => runtime.media ? 'VIDEO_FRAME_SAMPLING' : runtime.frames.length > 1 ? 'IMAGE_SEQUENCE' : 'IMAGE_SINGLE_STATE',
        viewFrame: frameId => {
          const frame = runtime.frames.find(item => item.id === frameId || item.frameIds?.includes(frameId));
          if (!frame) { status(runtime, statusLine, '当前没有该帧的本地预览，请在舞谱来源中重新关联原媒体'); return false; }
          frameGrid.querySelectorAll('[data-frame-id]').forEach(element => { element.style.outline = element.dataset.frameId === frame.id ? '2px solid #79cfe0' : ''; if (element.dataset.frameId === frame.id) element.scrollIntoView({block: 'nearest'}); });
          if (runtime.media) runtime.media.currentTime = (frame.timeMs ?? frame.requestedTimeMs) / 1000;
          return true;
        },
        onChanged: () => { stop(runtime); runtime.results = []; renderOutputs(); }
      });
    }
    runtime.view = {panel, output, generateButton, visualScoreButton, cancelButton, statusLine};
    const apiDetails = ctx.renderAPISettings(panel);
    button('带入当前舞谱', toolbar, () => {
      const project = ctx.getProject(); runtime.sourceText = ctx.core.renderText(project); runtime.target = 'SCORE_TO_TEXT';
      ctx.legacy.transText = runtime.sourceText; runtime.lastLegacyText = runtime.sourceText; mount(el, ctx);
    });
    mode.onchange = () => { stop(runtime); runtime.target = mode.value; runtime.results = []; runtime.lexical = null; runtime.status = ''; mount(el, ctx); };
    const markChanged = () => { stop(runtime); runtime.results = []; runtime.lexical = null; output.replaceChildren(); status(runtime, statusLine, '输入已改变'); generateButton.disabled = runtime.target === 'LEXICAL'; cancelButton.disabled = true; };
    textArea.oninput = () => { runtime.sourceText = textArea.value; ctx.legacy.transText = textArea.value; runtime.lastLegacyText = textArea.value; markChanged(); };
    contextInput.oninput = () => { runtime.context = contextInput.value; markChanged(); };
    [interval, clipStart, clipEnd, minimumInterval].forEach(input => { input.onchange = () => { runtime.interval = Number(interval.value); runtime.clipStart = Number(clipStart.value); runtime.clipEnd = clipEnd.value === '' ? null : Number(clipEnd.value); runtime.minimumInterval = Number(minimumInterval.value); stop(runtime); runtime.results = []; boundaries.replaceChildren(); renderFrames(); renderOutputs(); status(runtime, statusLine, '取帧条件已改变；已有帧保留，可重取范围或局部加密'); }; });
    differenceThreshold.onchange = () => { runtime.differenceThreshold = differenceThreshold.value === '' ? null : Number(differenceThreshold.value) / 100; boundaries.replaceChildren(); };
    textArea.hidden = runtime.target === 'VISUAL_TO_SCORE'; mediaArea.hidden = runtime.target !== 'VISUAL_TO_SCORE';
    contextDetails.hidden = runtime.target === 'LEXICAL'; apiDetails.hidden = runtime.target === 'LEXICAL';
    generateButton.disabled = runtime.target === 'LEXICAL';
    if (runtime.target === 'VISUAL_TO_SCORE' && root.TriAxisVisualTranslation) generateButton.textContent = '生成事件稿（API）';
    analyzeButton.textContent = runtime.target === 'LEXICAL' ? '检查字词身份' : runtime.target === 'VISUAL_TO_SCORE' ? '检查来源帧' : '解析已有舞谱';
    const sampleButton = button('取帧', sampling, async () => {
      if (!runtime.media || !runtime.sourceFile) return;
      stop(runtime); const epoch = runtime.epoch, controller = new AbortController(); runtime.controller = controller;
      sampleButton.disabled = true; cancelButton.disabled = false; runtime.frames = []; runtime.results = []; renderFrames(); renderOutputs();
      try {
        const times = T.samplingTimes(runtime.media.duration, Number(interval.value), Number(clipStart.value), clipEnd.value === '' ? runtime.media.duration : Number(clipEnd.value));
        for (let index = 0; index < times.length; index++) {
          status(runtime, statusLine, '正在读取本地帧 ' + (index + 1) + ' / ' + times.length);
          const frame = await sampleVideoFrame(runtime.media, times[index], runtime, controller.signal);
          if (epoch !== runtime.epoch) return;
          if (root.TriAxisMediaSampling) {
            const combined = root.TriAxisMediaSampling.mergeFrames(runtime.frames, [frame], {maxFrames: 48});
            if (!combined.ok) throw new Error(combined.message || combined.code || '帧合并未完成');
            runtime.frames = combined.frames;
          } else runtime.frames.push(frame);
          renderFrames();
        }
        status(runtime, statusLine, '已取 ' + runtime.frames.length + ' 帧' + (runtime.frames.some(frame => frame.timeMs === null) ? '；部分帧时间待核实' : ' · 保留实际帧时间'));
      } catch (error) { if (epoch === runtime.epoch) status(runtime, statusLine, error.message); }
      finally { if (epoch === runtime.epoch) { runtime.controller = null; cancelButton.disabled = true; renderEventWorkbench(); } sampleButton.disabled = false; }
    });
    const refineButton = button('局部加密', sampling, async () => {
      if (!runtime.media || !root.TriAxisMediaSampling) return;
      const plan = root.TriAxisMediaSampling.planRefinement({frames: runtime.frames, startMs: Number(clipStart.value) * 1000, endMs: (clipEnd.value === '' ? runtime.media.duration : Number(clipEnd.value)) * 1000, intervalMs: Number(interval.value), minIntervalMs: Number(minimumInterval.value), durationMs: runtime.media.duration * 1000, maxFrames: 48, sourceHash: runtime.sourceId});
      if (!plan.ok) { status(runtime, statusLine, plan.message || plan.code); return; }
      stop(runtime); const epoch = runtime.epoch, controller = new AbortController(); runtime.controller = controller;
      refineButton.disabled = true; cancelButton.disabled = false; runtime.results = []; renderOutputs();
      try {
        for (const time of plan.requestTimesMs) {
          status(runtime, statusLine, '局部加密 · 已保留 ' + runtime.frames.length + ' 帧');
          const frame = await sampleVideoFrame(runtime.media, time / 1000, runtime, controller.signal);
          if (epoch !== runtime.epoch) return;
          const combined = root.TriAxisMediaSampling.mergeFrames(runtime.frames, [frame], {maxFrames: 48});
          if (!combined.ok) throw new Error(combined.message || combined.code || '帧合并未完成');
          runtime.frames = combined.frames; renderFrames();
        }
        status(runtime, statusLine, '局部加密完成 · 保留 ' + runtime.frames.length + ' 帧');
      } catch (error) { if (epoch === runtime.epoch) status(runtime, statusLine, error.message); }
      finally { refineButton.disabled = false; if (epoch === runtime.epoch) { runtime.controller = null; cancelButton.disabled = true; renderEventWorkbench(); } }
    });
    button('检查帧差', sampling, () => {
      boundaries.replaceChildren();
      const threshold = differenceThreshold.value === '' ? null : Number(differenceThreshold.value) / 100;
      if (threshold === null || !Number.isFinite(threshold) || threshold <= 0 || threshold > 1) { status(runtime, statusLine, '请指定大于0%、不超过100%的帧差阈值'); return; }
      if (!root.TriAxisMediaSampling) return;
      const result = root.TriAxisMediaSampling.boundaryCandidates(runtime.frames, {threshold});
      if (!result.ok) { status(runtime, statusLine, result.message || result.code || '帧差资料不完整'); return; }
      for (const candidate of result.candidates) button((candidate.startMs / 1000).toFixed(3) + '–' + (candidate.endMs / 1000).toFixed(3) + ' s', boundaries, () => {
        clipStart.value = candidate.startMs / 1000; clipEnd.value = candidate.endMs / 1000;
        runtime.clipStart = Number(clipStart.value); runtime.clipEnd = Number(clipEnd.value);
        status(runtime, statusLine, '已选帧差范围，可调整间隔后局部加密；帧差不等于动作边界');
      });
      status(runtime, statusLine, result.candidates.length + ' 个帧差候选 · 尚非动作判断');
    });
    mediaInput.onchange = async () => {
      const files = [...mediaInput.files]; if (!files.length) return;
      stop(runtime); const epoch = runtime.epoch; runtime.results = []; runtime.frames = [];
      if (runtime.media) { runtime.media.pause(); runtime.media.removeAttribute('src'); runtime.media.load(); }
      if (runtime.mediaUrl) URL.revokeObjectURL(runtime.mediaUrl);
      runtime.media = null; runtime.mediaUrl = null; runtime.sourceFile = null; runtime.sourceId = null; videoHost.replaceChildren(); renderFrames(); renderOutputs();
      try {
        if (files.length > 48) throw new Error('一次最多选48幅图像');
        const videoFiles = files.filter(file => file.type.startsWith('video/'));
        if (videoFiles.length && files.length !== 1) throw new Error('视频请单独选取；图像可以多选');
        if (files.some(file => file.size > 300 * 1024 * 1024)) throw new Error('单个文件不能超过300MB');
        if (videoFiles.length) {
          const file = files[0], sourceId = await fileHash(file); if (epoch !== runtime.epoch) return;
          runtime.sourceFile = file; runtime.sourceId = sourceId;
          const video = document.createElement('video'); video.controls = true; video.preload = 'auto'; video.muted = true; video.playsInline = true; video.style.cssText = 'max-width:100%;max-height:300px';
          runtime.media = video; runtime.mediaUrl = URL.createObjectURL(file); videoHost.appendChild(video);
          const loaded = mediaEvent(video, 'loadedmetadata'); video.src = runtime.mediaUrl; await loaded;
          if (epoch !== runtime.epoch) return;
          if (!Number.isFinite(video.duration) || video.duration <= 0) throw new Error('无法读取视频时长');
          runtime.clipStart = 0; runtime.clipEnd = video.duration; clipStart.value = 0; clipEnd.value = video.duration;
          sampling.hidden = false; status(runtime, statusLine, '视频已在本机打开，请取帧');
        } else {
          if (files.some(file => !/^image\/(png|jpeg|webp)$/.test(file.type))) throw new Error('图像支持PNG、JPEG与WebP');
          for (let index = 0; index < files.length; index++) {
            const sourceId = await fileHash(files[index]), frame = await imageFrame(files[index], index, sourceId);
            if (epoch !== runtime.epoch) return; runtime.frames.push(frame);
          }
          status(runtime, statusLine, '已在本机读取 ' + files.length + ' 幅图像'); sampling.hidden = true;
        }
      } catch (error) { if (epoch === runtime.epoch) status(runtime, statusLine, error.message); }
      if (epoch !== runtime.epoch) return;
      renderFrames();
      renderEventWorkbench();
    };
    function renderFrames() {
      frameGrid.replaceChildren(); mediaSummary.textContent = runtime.frames.length ? runtime.frames.length + ' 帧 · 按生成时发送这些帧' : '本地预览';
      sampling.hidden = !runtime.media;
      if (runtime.media && runtime.media.parentElement !== videoHost) videoHost.appendChild(runtime.media);
      const orderedFrames = runtime.media ? runtime.frames.slice().sort((a,b) => (a.timeMs ?? a.requestedTimeMs ?? 0) - (b.timeMs ?? b.requestedTimeMs ?? 0)) : runtime.frames;
      orderedFrames.forEach(frame => {
        const item = button('', frameGrid, () => { if (runtime.media) runtime.media.currentTime = (frame.timeMs == null ? frame.requestedTimeMs : frame.timeMs) / 1000; });
        item.dataset.frameId = frame.id; item.style.cssText = 'width:120px;padding:4px;white-space:normal';
        const img = node('img', null, item); img.src = frame.dataUrl; img.alt = frame.filename; img.style.cssText = 'width:110px;height:72px;object-fit:contain;display:block';
        node('span', T.captionFrame(frame), item);
      });
    }
    function analyzeLocal() {
      stop(runtime); runtime.results = []; output.replaceChildren();
      try {
        if (runtime.target === 'VISUAL_TO_SCORE') {
          if (!runtime.frames.length) throw new Error('请先读取图像或取帧');
          status(runtime, statusLine, runtime.frames.length + ' 帧已就绪；尚未发送API'); return;
        }
        if (runtime.target === 'LEXICAL') {
          runtime.lexical = T.lexicalIdentity(runtime.sourceText, ctx.lexicon);
          runtime.lexicalPrepared = root.TriAxisTranslationLattice?.prepareLexical({sourceText: runtime.sourceText, context: runtime.context}, envFor(ctx)); renderOutputs();
          status(runtime, statusLine, runtime.lexical.complete ? '身份与类型检查通过' : '可人工选择二字链；语义推荐尚未标定'); return;
        }
        const parsed = T.parseScore(runtime.sourceText, envFor(ctx));
        if (!parsed.ok) throw new Error((parsed.errors[0] || parsed.formalIssues[0] || {}).message || '这不是可直接解析的舞谱；可使用API生成候选');
        runtime.direct = parsed; status(runtime, statusLine, '舞谱结构已核对 · 可直接加入');
        const text = node('textarea', null, output); text.value = ctx.core.renderText(parsed.project); text.readOnly = true; text.rows = 4;
        button('直接加入舞谱', output, () => { if (appendChecked(runtime.sourceText)) { runtime.direct = null; output.replaceChildren(); status(runtime, statusLine, '已加入舞谱'); } });
      } catch (error) { status(runtime, statusLine, error.message); }
    }
    function appendChecked(text) {
      const parsed = T.parseScore(text, envFor(ctx));
      if (!parsed.ok) { status(runtime, statusLine, '舞谱未通过结构检查'); return false; }
      const gate = T.preflightAppend(ctx.getProject(), parsed.project, ctx.lexicon, ctx.legacy.lib);
      if (!gate.ok) { status(runtime, statusLine, gate.message); return false; }
      return ctx.appendParsedText(text);
    }
    function appendProject(project) {
      const legacy = ctx.core.toLegacyState(project);
      ctx.legacy.scoreUnits.push(...legacy.scoreUnits);
      ctx.legacy.scoreSentenceTiming = {...ctx.legacy.scoreSentenceTiming, ...legacy.scoreSentenceTiming};
      ctx.legacy.scoreSel = null; ctx.legacy.scoreAnchor = null; ctx.legacy.scoreCursor = ctx.legacy.scoreUnits.length;
    }
    function viewOutputSource(source) {
      if (source.sourceSpans?.length && runtime.sourceText === source.sourceText) { const span=source.sourceSpans[0]; textArea.focus(); textArea.setSelectionRange(span.start,span.end); }
      if (source.frameIds?.length) {
        const fid=source.frameIds[0], frame=runtime.frames.find(f=>f.id===fid||f.frameIds?.includes(fid));
        if(frame){ frameGrid.querySelectorAll('[data-frame-id]').forEach(e=>{const selected=e.dataset.frameId===frame.id;e.style.outline=selected?'2px solid #79cfe0':'';if(selected)e.scrollIntoView({block:'nearest'});});if(runtime.media&&Number.isFinite(frame.timeMs))runtime.media.currentTime=frame.timeMs/1000;return; }
        const view=[...panel.querySelectorAll('button')].find(b=>b.title===fid);
        if(view){const section=view.closest('details');if(section)section.open=true;if(!view.disabled)view.click();else{view.scrollIntoView({block:'nearest'});status(runtime,statusLine,'请先在舞谱来源中重新关联原媒体，再回看此帧');}return;}
      }
      if(source.timelineId){root.TriAxisVisualEventsUI?.focus?.(ctx,source.timelineId,source.eventIds?.[0]);runtime.target='VISUAL_TO_SCORE';ctx.openVisualTimeline?.(source.timelineId);return;}
      if(source.scoreSentenceIds?.length){const sid=source.scoreSentenceIds.find(id=>ctx.getProject().score.sentences.some(s=>s.id===id));if(sid)ctx.selectSentence(sid);}
    }
    function makeOutputRecord(result,project,accepted=false) {
      const O=root.TriAxisTranslationOutputsUI;if(!O)throw Error('文本联动模块尚未载入');
      const snapshot=ctx.core.clone(project||result.project);if(!accepted)for(const s of snapshot.score.sentences)for(const u of s.units)if(u.translation_provenance){u.translation_provenance.method='LLM_CANDIDATE_PENDING_REVIEW';u.translation_provenance.validation={...u.translation_provenance.validation,review:'USER_REVIEW_REQUIRED'};}
      return O.create({...result,project:snapshot},result.input,result.metadata,envFor(ctx),{ownerProjectId:ctx.getProject().project_id});
    }
    function renderSharedOutputs() {
      sharedOutputsHost.replaceChildren();const O=root.TriAxisTranslationOutputsUI;if(!O)return;
      O.mount(sharedOutputsHost,ctx,{env:envFor(ctx),viewSource:viewOutputSource,onAdopt:(displayed,reason)=>{
        const workspace=ctx.legacy.translationWorkspace||{},saved=(workspace.translationOutputs||[]).find(r=>r.id===displayed.id);
        if(!saved||ctx.core.stableStringify(saved)!==ctx.core.stableStringify(displayed))throw Error('文本稿已变化，请重新查看');
        const valid=O.validate(saved,envFor(ctx));if(!valid.ok)throw Error(valid.errors.join('；'));const current=O.sourceStatus(saved,ctx);if(!current.ok)throw Error(current.message);if(saved.acceptances.length)throw Error('此稿舞谱已经采纳');
        const project=ctx.core.clone(saved.score_project),gate=T.preflightAppend(ctx.getProject(),project,ctx.lexicon,ctx.legacy.lib);if(!gate.ok)throw Error(gate.message);
        for(const s of project.score.sentences)for(const u of s.units)if(u.translation_provenance){u.translation_provenance.method='USER_REVIEWED_SAVED_TEXT_CANDIDATE';u.translation_provenance.review_reason=reason;u.translation_provenance.validation={...u.translation_provenance.validation,review:'USER_ACCEPTED'};}
        const next=ctx.core.clone(saved);next.score_project=ctx.core.clone(project);next.acceptances.push({id:id(),reason,sentenceIds:project.score.sentences.map(s=>s.id),unitIds:project.score.sentences.flatMap(s=>s.units.map(u=>u.id))});next.revision++;
        return ctx.commitLegacy(()=>{appendProject(project);ctx.legacy.translationWorkspace=O.put(workspace,next,envFor(ctx),saved.revision);},'已采纳文本稿舞谱，可撤销');
      }});
    }
    function renderSavedLattices() {
      if (runtime.target !== 'TEXT_TO_SCORE' || !root.TriAxisTranslationLatticeUI) return;
      const workspace = ctx.legacy.translationWorkspace || {}, lattices = workspace.textLattices || [];
      if (!Array.isArray(lattices) || lattices.some(item => !item || typeof item.id !== 'string' || typeof item.sourceText !== 'string')) { node('p', '保存的文字候选稿格式需要修正；原资料仍保留在工程中', output); return; }
      if (!lattices.length) return;
      const details = node('details', null, output); details.className = 'v2-settings'; details.open = true;
      node('summary', '文字事件候选稿 · ' + lattices.length, details);
      const picker = node('select', null, details); picker.setAttribute('aria-label', '文字事件候选稿');
      lattices.forEach((lattice, index) => { const option = node('option', '稿 ' + (index + 1) + ' · ' + lattice.sourceText.slice(0, 24), picker); option.value = lattice.id; });
      const lattice = lattices.find(item => item.id === workspace.activeTextLatticeId) || lattices[lattices.length - 1]; picker.value = lattice.id;
      picker.onchange = () => ctx.commitLegacy(() => { ctx.legacy.translationWorkspace.activeTextLatticeId = picker.value; }, '已切换文字事件稿');
      const source = node('textarea', null, details); source.readOnly = true; source.rows = 3; source.value = lattice.sourceText; source.setAttribute('aria-label', '候选稿原文');
      const host = node('div', null, details);
      try { root.TriAxisTranslationLatticeUI.mountLattice(host, lattice, ctx, {
        env: envFor(ctx), selectSource: (start, end) => { source.focus(); source.setSelectionRange(start, end); },
        onLatticeRevised: next => {
          const state=ctx.legacy.translationWorkspace||{},saved=(state.textLattices||[]).find(item=>item.id===lattice.id);
          if(!saved||ctx.core.stableStringify(saved)!==ctx.core.stableStringify(lattice)||next?.id!==lattice.id)throw Error('候选稿已变化，请重新编辑');
          const revised=ctx.core.clone(next);
          return ctx.commitLegacy(()=>{ctx.legacy.translationWorkspace={...state,textLattices:state.textLattices.map(item=>item.id===lattice.id?revised:item),activeTextLatticeId:lattice.id};},'已保存人工事件关系裁定，可撤销');
        },
        onPathChosen: (path, reviewReason) => {
          try {
            const current = ctx.legacy.translationWorkspace || {}, saved = (current.textLattices || []).find(item => item.id === lattice.id);
            if (!saved || JSON.stringify(saved) !== JSON.stringify(lattice)) throw new Error('候选稿已改变，请重新审阅');
            if ((current.acceptedTextPaths || []).some(item => item.latticeId === lattice.id && item.pathId === path.id)) throw new Error('这条组合已采纳，可先撤销再重选');
            const fresh = root.TriAxisTranslationLattice.validatePathChoice(saved, path.choices, envFor(ctx)), selected = fresh.path;
            if (!fresh.ok || !selected?.ok || selected.id !== path.id) throw new Error('当前候选组合未通过检查');
            const reason = path.reviewReason?.trim() || (typeof reviewReason === 'string' ? reviewReason.trim() : reviewReason?.reason?.trim());
            if (!reason) throw new Error('请填写人工选择理由');
            const project = ctx.core.clone(selected.project), acceptanceId = id();
            const gate = T.preflightAppend(ctx.getProject(), project, ctx.lexicon, ctx.legacy.lib); if (!gate.ok) throw new Error(gate.message);
            project.score.sentences.forEach(sentence => sentence.units.forEach(unit => { unit.translation_provenance = {translation_id: acceptanceId, method: 'USER_REVIEWED_EVENT_PATH', model: saved.model || null, source_type: 'TEXT_TO_SCORE', source_text: saved.sourceText, lattice_id: saved.id, path_id: selected.id, review_reason: reason, alignment: selected.trace.nodes.filter(link => link.unitId === unit.id), semantic_math: 'FROZEN_SEMANTIC_SELECTOR_NOT_CONFIGURED'}; }));
            return ctx.commitLegacy(() => { appendProject(project); const state = ctx.legacy.translationWorkspace; state.acceptedTextPaths = [...(state.acceptedTextPaths || []), {id: acceptanceId, latticeId: saved.id, pathId: selected.id, reason, trace: selected.trace, candidateMaterials: project.materials.translationLattice, semanticScore: null, machineRecommended: false}];
              const O=root.TriAxisTranslationOutputsUI;if(O){const alignment=project.score.sentences.flatMap((s,si)=>s.units.flatMap((u,ui)=>selected.trace.nodes.filter(n=>n.unitId===u.id).map(n=>({sentence_index:si,unit_index:ui,sourceSpans:n.sourceSpans||[]}))));const record=O.create({ok:true,project,candidate:{alignment}},{target:'TEXT_TO_SCORE',text:saved.sourceText,frames:[]},{id:acceptanceId,model:saved.model},envFor(ctx),{origin:'USER_CHOSEN_PATH',ownerProjectId:ctx.getProject().project_id,latticeId:saved.id,latticeSignature:ctx.core.stableStringify(saved)});record.acceptances.push({id:acceptanceId,reason,sentenceIds:project.score.sentences.map(s=>s.id),unitIds:project.score.sentences.flatMap(s=>s.units.map(u=>u.id))});ctx.legacy.translationWorkspace=O.put(state,record,envFor(ctx));}
            }, '已采纳人工选择的组合，可撤销');
          } catch (error) { ctx.notify(error.message, true); return false; }
        }
      }); } catch (error) { node('p', '候选稿待修正：' + error.message, host); }
    }
    async function generate(stage) {
      stop(runtime); runtime.results = []; runtime.lexical = null; renderOutputs();
      const epoch = runtime.epoch, controller = new AbortController(); runtime.controller = controller;
      const input = {target: runtime.target, text: runtime.sourceText, context: runtime.context, frames: runtime.frames.slice()};
      const visual = root.TriAxisVisualTranslation, visualScoreMode = input.target === 'VISUAL_TO_SCORE' && stage === 'VISUAL_SCORE', visualEventMode = input.target === 'VISUAL_TO_SCORE' && !visualScoreMode && !!visual;
      if (visualScoreMode) {
        input.visualTimeline = activeVisualTimeline();
        const needed = new Set((input.visualTimeline?.events || []).filter(event => event.lifecycle === 'ACTIVE' && event.boundary_status === 'HUMAN_CONFIRMED').flatMap(event => event.evidence_frames));
        input.frames = [...new Map([...runtime.reviewedFrames.values(), ...runtime.frames].map(frame => [frame.id, frame])).values()].filter(frame => needed.has(frame.id));
      }
      if (visualEventMode) input.timelineId = 'visual-' + id();
      generateButton.disabled = true; visualScoreButton.disabled = true; cancelButton.disabled = false;
      try {
        if (input.target === 'VISUAL_TO_SCORE' && !visual) throw new Error('视觉事件接驳模块未就绪');
        const snapshot = signature(runtime, ctx), latticeMode = input.target === 'TEXT_TO_SCORE' && !!root.TriAxisTranslationLattice;
        const job = visualScoreMode ? visual.makeScoreJob(input.visualTimeline, input.frames, envFor(ctx)) : visualEventMode ? visual.makeEventJob(input, envFor(ctx)) : latticeMode ? T.makeLatticeJob(input, envFor(ctx)) : T.makeJob(input, envFor(ctx));
        status(runtime, statusLine, input.frames.length ? '正在发送已预览的 ' + input.frames.length + ' 帧…' : '正在请求翻译候选…');
        const response = await ctx.api.request(ctx.apiConfig(), job, {signal: controller.signal});
        if (epoch !== runtime.epoch) return;
        if (snapshot !== signature(runtime, ctx)) { status(runtime, statusLine, '输入、设置或舞谱已改变，旧结果已丢弃'); return; }
        if (visualEventMode) {
          const result = visual.readEventReply(response, input, {...envFor(ctx), model: response.model || null}), timeline = result.timeline;
          const saved = ctx.commitLegacy(() => {
            const workspace = ctx.legacy.translationWorkspace || (ctx.legacy.translationWorkspace = {});
            workspace.visualTimelines = [...(workspace.visualTimelines || []), timeline]; workspace.activeVisualTimelineId = timeline.timeline_id;
          }, '已保存视觉事件候选稿；请先核对来源和未知项');
          if (saved !== false) { status(runtime, runtime.view?.statusLine, '视觉事件候选稿已保存 · 等待人工核对'); const details = document.getElementById('v2-visual-events'); if (details) details.open = true; }
          return;
        }
        if (latticeMode) {
          const lattice = T.readLatticeReply(response, input, envFor(ctx), root.TriAxisTranslationLattice);
          lattice.proposalId = lattice.id; lattice.id = 'text-' + id();
          lattice.model = response.model || null;
          const saved = ctx.commitLegacy(() => {
            const workspace = ctx.legacy.translationWorkspace || (ctx.legacy.translationWorkspace = {});
            workspace.textLattices = [...(workspace.textLattices || []), lattice]; workspace.activeTextLatticeId = lattice.id;
          }, '已保存文字事件候选稿；等待人工审阅');
          if (saved !== false) status(runtime, runtime.view?.statusLine, '事件候选稿已保存 · 等待人工选择；尚无语义评分');
          return;
        }
        const checked = visualScoreMode ? visual.readScoreReply(response, input.visualTimeline, input.frames, envFor(ctx)) : T.readCandidates(response, input, envFor(ctx));
        runtime.results = checked.map(result => ({...result, input, metadata: {id: id(), model: response.model, method: visualScoreMode ? 'USER_REVIEWED_VISUAL_EVENT_CANDIDATE' : 'USER_REVIEWED_LLM_CANDIDATE'}, sourceSignature: snapshot, consumed: false}));
        const count = runtime.results.filter(result => result.ok).length;
        status(runtime, statusLine, count + ' 项结构合格候选 · 待人工审阅；语义数学选择尚未配置'); renderOutputs();
      } catch (error) { if (epoch === runtime.epoch) status(runtime, statusLine, error.message); }
      finally { if (epoch === runtime.epoch) { runtime.controller = null; generateButton.disabled = runtime.target === 'LEXICAL'; visualScoreButton.disabled = !activeVisualTimeline()?.events?.some(event => event.lifecycle === 'ACTIVE' && event.boundary_status === 'HUMAN_CONFIRMED'); cancelButton.disabled = true; } }
    }
    function renderOutputs() {
      output.replaceChildren();
      renderSharedOutputs();
      renderSavedLattices();
      if (runtime.lexical) {
        const result = runtime.lexical;
        if (runtime.lexicalPrepared && root.TriAxisTranslationLatticeUI) {
          root.TriAxisTranslationLatticeUI.mountLexical(output, runtime.lexicalPrepared, ctx, {
            env: envFor(ctx), selectSource: (start, end) => { textArea.focus(); textArea.setSelectionRange(start, end); },
            onLexicalResolved: resolved => {
              if (!resolved.ok) return false;
              const tokens = resolved.slots.flatMap(slot => slot.kind === 'SEPARATOR' ? [] : slot.kind === 'DIRECT_OPERATOR' ? ['【' + slot.operator + '：' + slot.target[0] + '】'] : slot.kind === 'TERMINAL' ? [slot.target[0]] : slot.target.map(glyph => '全身' + glyph));
              const text = tokens.map(token => token + '。').join(''), parsed = T.parseScore(text, envFor(ctx));
              if (!parsed.ok) { ctx.notify('顺序稿未通过结构检查，请调整参与资源', true); return false; }
              const recordId = id();
              parsed.project.score.sentences.forEach(sentence => sentence.units.forEach(unit => { unit.translation_provenance = {translation_id: recordId, method: 'USER_ALIGNED_LEXICAL_CHAIN', source_type: 'LEXICAL', source_text: resolved.sourceText, pool_id: resolved.poolId, semantic_math: 'FROZEN_SEMANTIC_SELECTOR_NOT_CONFIGURED'}; }));
              output.querySelector('[data-lexical-preview]')?.remove();
              const preview = node('section', null, output); preview.dataset.lexicalPreview = 'true';
              node('p', resolved.chain.join('—'), preview);
              const area = node('textarea', null, preview); area.value = text; area.readOnly = true; area.rows = 3; area.setAttribute('aria-label', '字词顺序舞谱预览');
              button('逐单元成句加入舞谱', preview, () => {
                const gate = T.preflightAppend(ctx.getProject(), parsed.project, ctx.lexicon, ctx.legacy.lib); if (!gate.ok) { ctx.notify(gate.message, true); return false; }
                return ctx.commitLegacy(() => { appendProject(parsed.project); const workspace = ctx.legacy.translationWorkspace || (ctx.legacy.translationWorkspace = {}); workspace.lexicalAlignments = [...(workspace.lexicalAlignments || []), {...resolved, id: recordId}]; }, '已采纳字词人工对齐，可撤销');
              });
              return true;
            }
          });
          return;
        }
        result.source_units.filter(unit => unit.type !== 'SEPARATOR').forEach(unit => {
          node('p', (unit.source_text || unit.source) + ' → ' + (unit.type === 'IDENTITY' ? unit.source : unit.type === 'DIRECT_OPERATOR' ? '【' + unit.operator + '：' + unit.source + '】' : unit.type === 'TERMINAL' ? '终止资源 ' + unit.source : '待数学选择的二字链'), output);
        });
        const row = node('div', null, output); row.className = 'chtools';
        button('复制结果', row, () => copy(JSON.stringify(result, null, 2), ctx));
        const add = button('以全身顺序加入舞谱', row, () => { if (appendChecked(T.lexicalAsSequentialScore(result))) { runtime.lexical = null; renderOutputs(); status(runtime, statusLine, '已按顺序加入舞谱'); } }); add.disabled = !result.complete;
      }
      runtime.results.forEach((result, index) => {
        const item = node('section', null, output); item.style.cssText = 'border-top:1px solid var(--line,#444);padding:12px 0';
        node('strong', '候选 ' + (index + 1), item);
        if (!result.ok) { node('p', result.errors.join('；'), item); return; }
        const texts = [['舞谱', result.candidate.score_text], ['感觉字作文', result.candidate.essay], ['动作实现文', result.candidate.motion]].filter(pair => pair[1]);
        texts.forEach(([label, content]) => { node('label', label, item); const area = node('textarea', null, item); area.rows = 3; area.value = content; area.readOnly = true; area.setAttribute('aria-label', label + '候选'); });
        if (result.candidate.reason) node('p', result.candidate.reason, item);
        if (result.candidate.uncertainties.length) node('p', '未决：' + result.candidate.uncertainties.join('；'), item);
        result.candidate.source_omissions?.forEach(part => node('p', '未译入：“' + result.input.text.slice(part.source_start, part.source_end) + '” · ' + part.reason, item));
        result.candidate.event_omissions?.forEach(part => node('p', '未译入事件：' + part.event_id + ' · ' + part.reason, item));
        const links = node('div', null, item); links.className = 'chtools';
        result.candidate.alignment.forEach(link => {
          button('第' + (link.sentence_index + 1) + '句·单元' + (link.unit_index + 1), links, () => {
            if (runtime.target !== 'VISUAL_TO_SCORE' && Number.isInteger(link.source_start)) { textArea.focus(); textArea.setSelectionRange(link.source_start, link.source_end); }
            frameGrid.querySelectorAll('[data-frame-id]').forEach(frameEl => { const selected = (link.frame_ids || []).includes(frameEl.dataset.frameId); frameEl.style.outline = selected ? '2px solid #79cfe0' : ''; if (selected) frameEl.scrollIntoView({block: 'nearest'}); });
            if (runtime.media && link.frame_ids?.length) { const frame = runtime.frames.find(frame => frame.id === link.frame_ids[0]); if (frame) runtime.media.currentTime = (frame.timeMs == null ? frame.requestedTimeMs : frame.timeMs) / 1000; }
          });
        });
        const row = node('div', null, item); row.className = 'chtools';
        if(root.TriAxisTranslationOutputsUI)button('联动审阅／编辑',row,()=>{
          try{if(signature(runtime,ctx)!==result.sourceSignature)throw Error('作品或输入已改变，请重新生成');const project=result.visual_context&&root.TriAxisVisualTranslation?root.TriAxisVisualTranslation.annotateScoreProject(result,result.metadata,envFor(ctx)):T.annotateProject(result,result.input,result.metadata);const record=makeOutputRecord(result,project);ctx.commitLegacy(()=>{ctx.legacy.translationWorkspace=root.TriAxisTranslationOutputsUI.put(ctx.legacy.translationWorkspace,record,envFor(ctx));},'已保存共同来源文本稿');const details=document.getElementById('v2-translation-outputs');if(details)details.open=true;}catch(e){ctx.notify(e.message,true);}
        });
        if (result.input.target !== 'SCORE_TO_TEXT') {
          const accept = button('确认并加入舞谱', row, () => {
            if (result.consumed) return;
            if (signature(runtime, ctx) !== result.sourceSignature) { status(runtime, statusLine, '作品或输入已改变，请重新生成'); accept.disabled = true; return; }
            try {
              const project = result.visual_context && root.TriAxisVisualTranslation ? root.TriAxisVisualTranslation.annotateScoreProject(result, result.metadata, envFor(ctx)) : T.annotateProject(result, result.input, result.metadata); result.consumed = true;
              const gate = T.preflightAppend(ctx.getProject(), project, ctx.lexicon, ctx.legacy.lib);
              if (!gate.ok) { result.consumed = false; status(runtime, statusLine, gate.message); return; }
              const success = ctx.commitLegacy(() => { appendProject(project);if(root.TriAxisTranslationOutputsUI){const record=makeOutputRecord(result,project,true);record.acceptances.push({id:id(),reason:result.candidate.reason||'用户确认此翻译候选',sentenceIds:project.score.sentences.map(s=>s.id),unitIds:project.score.sentences.flatMap(s=>s.units.map(u=>u.id))});ctx.legacy.translationWorkspace=root.TriAxisTranslationOutputsUI.put(ctx.legacy.translationWorkspace,record,envFor(ctx));} }, '已采纳翻译候选');
              if (success === false) result.consumed = false;
              else { accept.disabled = true; status(runtime, statusLine, '已采纳，可在舞谱中撤销'); }
            } catch (error) { result.consumed = false; status(runtime, statusLine, error.message); }
          }); accept.disabled = result.consumed;
        }
        button('复制', row, () => copy(texts.map(([label, content]) => label + '\n' + content).join('\n\n'), ctx));
        button('导出来源记录', row, () => download(JSON.stringify({version: T.VERSION, candidate: result.candidate, validation: result.validation, metadata: result.metadata, source_text: result.input.text, visual_timeline: result.input.visualTimeline || null, frames: result.input.frames.map(T.frameReference)}, null, 2), result.metadata.id + '.json'));
      });
    }
    renderFrames(); renderOutputs(); renderEventWorkbench();
    return {cancel: () => stop(runtime), runtime};
  }
  root.TriAxisTranslationUI = Object.freeze({mount, invalidate, reset});
})(typeof globalThis === 'object' ? globalThis : this);
