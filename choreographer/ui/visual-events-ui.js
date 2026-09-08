(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.TriAxisVisualEventsUI = api;
})(typeof globalThis === 'object' ? globalThis : this, function (root) {
  'use strict';
  const views = new WeakMap();
  const labels = {
    IMAGE_SINGLE_STATE: '单图状态', IMAGE_SEQUENCE: '有序图组', VIDEO_FRAME_SAMPLING: '视频取帧', VIDEO_NATIVE: '原生视频资料',
    PERSON: '人物', OBJECT: '对象', CONFIRMED: '已确认身份', TENTATIVE: '暂定身份', UNCERTAIN: '身份未确定',
    UNKNOWN: '未知', ANATOMICAL: '解剖参照', IMAGE_FRAME: '画面参照', STAGE: '舞台参照',
    LEFT: '左', RIGHT: '右', BILATERAL: '双侧', CENTRE: '中间',
    UNRESOLVED: '未确定', DIRECT_VISIBLE: '当前帧可见', SEQUENCE_INFERRED: '连续帧推知', USER_ADJUDICATED: '人工裁定', SENSOR_MEASURED: '外部传感器依据',
    YES: '是', NO: '否', NONE: '无遮挡', PARTIAL: '部分遮挡', FULL: '完全遮挡',
    STATIC_STATE: '静态状态', TEMPORAL_PROCESS: '时间过程', MODEL_CANDIDATE: '待复核', HUMAN_CONFIRMED: '人工已确认', HUMAN_REJECTED: '已拒绝',
    VISIBLE_HIGH: '可见证据较充分', VISIBLE_MEDIUM: '可见证据有限', RECONSTRUCTED_CANDIDATE: '重建候选', ACTIVE: '当前', SUPERSEDED: '已被替代'
  };
  function node(tag, parent, text) { const el = document.createElement(tag); if (text != null) el.textContent = text; if (parent) parent.appendChild(el); return el; }
  function row(parent) { const el = node('div', parent); el.className = 'v2-row'; return el; }
  function button(parent, text, action, disabled = false) { const el = node('button', parent, text); el.type = 'button'; el.disabled = disabled; el.onclick = action; return el; }
  function field(parent, caption, type, value, options = {}) {
    const label = node('label', parent, caption + ' '), input = node(type === 'textarea' ? 'textarea' : 'input', label);
    if (type !== 'textarea') input.type = type; else input.rows = options.rows || 2;
    input.value = value == null ? '' : String(value); input.setAttribute('aria-label', caption);
    if (options.min != null) input.min = String(options.min); if (type === 'number') input.step = 'any';
    if (options.placeholder) input.placeholder = options.placeholder; input.disabled = !!options.disabled;
    return input;
  }
  function select(parent, caption, entries, value) {
    const label = node('label', parent, caption + ' '), input = node('select', label); input.setAttribute('aria-label', caption);
    entries.forEach(entry => { const pair = Array.isArray(entry) ? entry : [entry, labels[entry] || entry], option = node('option', input, pair[1]); option.value = pair[0]; });
    input.value = value == null ? '' : value; return input;
  }
  function checkbox(parent, caption, value = false) { const label = node('label', parent), input = node('input', label); input.type = 'checkbox'; input.checked = value; input.setAttribute('aria-label', caption); node('span', label, caption); return input; }
  function frameTitle(frame) { return frame.timestamp_kind === 'STILL_IMAGE' ? (frame.filename || '图像') + ' · ' + frame.frame_id : (Number.isFinite(frame.decoded_timestamp_ms) ? (frame.decoded_timestamp_ms / 1000).toFixed(3) + ' s' : '实际时间未知') + ' · ' + frame.frame_id; }
  function checklist(parent, caption, entries, selected = []) {
    const wrap = node('fieldset', parent); node('legend', wrap, caption); const chosen = new Set(selected), controls = [];
    entries.forEach(([id, title]) => { const input = checkbox(wrap, title, chosen.has(id)); controls.push({id, input}); });
    return () => controls.filter(item => item.input.checked).map(item => item.id);
  }
  function number(input) { if (input.value.trim() === '') return null; const value = Number(input.value); if (!Number.isFinite(value)) throw Error('数字无效，请填写有限数或留空'); return value; }
  const lines = input => input.value.split(/\r?\n/).map(value => value.trim()).filter(Boolean);
  function mount(parent, ctx, hooks = {}) {
    const V = root.TriAxisVisualEvents;
    if (!V) { node('p', parent, '视觉事件核心尚未载入'); return; }
    const projectId = ctx.getProject()?.project_id || null;
    let state = views.get(ctx);
    if (!state || state.projectId !== projectId) { state = {projectId, open: false, trackOpen: false, timelineId: null, trackId: null, observationId: null, eventId: null, newEvent: false, mergeIds: new Set(), message: ''}; views.set(ctx, state); }
    const details = node('details', parent); details.id = 'v2-visual-events'; details.className = 'v2-inline'; details.open = state.open;
    const summary = node('summary', details, '视觉事件稿'), content = node('div', details);
    details.ontoggle = () => { state.open = details.open; };
    const workspace = () => ctx.legacy.translationWorkspace || {};
    function notify(error) { state.message = error.message || String(error); ctx.notify?.(state.message, true); const status = content.querySelector?.('[data-visual-events-status]'); if (status) status.textContent = state.message; }
    function run(action) { try { action(); } catch (error) { notify(error); } }
    function commit(nextWorkspace, label) {
      if ((ctx.getProject()?.project_id || null) !== projectId) throw Error('工程已经切换，请重新打开事件稿');
      const result = ctx.commitLegacy(() => { ctx.legacy.translationWorkspace = nextWorkspace; }, label);
      if (result === false) throw Error('事件稿修改未保存，请检查当前工程');
      state.message = label; hooks.onChanged?.();
      if (details.isConnected !== false) render();
    }
    function saveTimeline(displayed, transform, label, focus) {
      const current = workspace(), timelines = current.visualTimelines || [], found = timelines.find(t => t.timeline_id === displayed.timeline_id);
      if (!found || found.revision !== displayed.revision) throw Error('事件稿已变化，请重新选择后编辑');
      const next = transform(found);
      if (focus) focus(next);
      commit({...current, visualTimelines: timelines.map(t => t.timeline_id === next.timeline_id ? V.metadataOnly(next) : t), activeVisualTimelineId: next.timeline_id}, label);
    }
    function render() {
      content.replaceChildren(); const current = workspace(), savedTimelines = Array.isArray(current.visualTimelines) ? current.visualTimelines : [], invalid = [];
      if (current.visualTimelines != null && !Array.isArray(current.visualTimelines)) invalid.push('视觉事件稿列表必须为数组');
      // Validate before reading any optional record fields. Incomplete imports
      // remain in the project; a broken record must not crash the whole panel.
      const timelines = savedTimelines.flatMap((saved, index) => {
        try { const validation = V.validateTimeline(saved); if (!validation.ok) { invalid.push('稿' + (index + 1) + '：' + validation.errors.map(error => error.message).join('；')); return []; } return [V.metadataOnly(saved)]; }
        catch (error) { invalid.push('稿' + (index + 1) + '：' + error.message); return []; }
      });
      const timeline = timelines.find(t => t.timeline_id === current.activeVisualTimelineId) || timelines[0] || null;
      if (state.timelineId !== timeline?.timeline_id) { state.timelineId = timeline?.timeline_id || null; state.trackId = null; state.observationId = null; state.eventId = null; state.mergeIds.clear(); }
      summary.textContent = '视觉事件稿' + (savedTimelines.length ? ' · ' + savedTimelines.length + ' 稿' : '');
      invalid.forEach(message => { node('p', content, '此稿暂不可编辑，原记录已保留：' + message).className = 'v2-error'; });
      const toolbar = row(content), choose = select(toolbar, '当前事件稿', timelines.map((t, i) => [t.timeline_id, '稿' + (i + 1) + ' · ' + (labels[t.input_mode] || t.input_mode) + ' · ' + t.events.length + '事件']), timeline?.timeline_id || ''); choose.disabled = !timelines.length;
      choose.onchange = () => run(() => { state.eventId = null; state.trackId = null; state.observationId = null; state.newEvent = false; state.mergeIds.clear(); commit({...workspace(), activeVisualTimelineId: choose.value}, '已切换视觉事件稿'); });
      button(toolbar, '从当前帧新建', () => run(() => {
        const frames = hooks.getFrames?.() || [], mode = hooks.getInputMode?.() || (frames.length === 1 && (frames[0].timestampKind || frames[0].timestamp_kind) === 'STILL_IMAGE' ? 'IMAGE_SINGLE_STATE' : frames.every(f => (f.timestampKind || f.timestamp_kind) === 'STILL_IMAGE') ? 'IMAGE_SEQUENCE' : 'VIDEO_FRAME_SAMPLING');
        const nonce = root.crypto?.randomUUID ? root.crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
        const fresh = V.createTimeline(frames, mode, {timeline_id: 'visual-' + nonce});
        state.trackId = null; state.observationId = null; state.eventId = null; state.newEvent = true; state.open = true; details.open = true;
        commit({...workspace(), visualTimelines: [...(workspace().visualTimelines || []), fresh], activeVisualTimelineId: fresh.timeline_id}, '已从当前帧建立人工事件稿');
      }), !(hooks.getFrames?.() || []).length);
      button(toolbar, '撤销最近编辑', () => run(() => { ctx.undoProject?.(); hooks.onChanged?.(); }), !ctx.undoProject || !ctx.legacy.scoreHist?.length);
      button(toolbar, '重做最近编辑', () => run(() => { ctx.redoProject?.(); hooks.onChanged?.(); }), !ctx.redoProject || !ctx.legacy.scoreRedo?.length);
      const status = node('p', content, state.message); status.className = 'v2-status'; status.dataset.visualEventsStatus = 'true';
      if (!timeline) { node('p', content, '先选择图像或取帧，再建立人工事件稿。').className = 'compactnote'; return; }
      node('p', content, '人工登记；确认只针对当前证据，不代表自动识别或正式语义译码完成。').className = 'compactnote';
      const sourceRow = row(content);
      timeline.frames.forEach(frame => button(sourceRow, frameTitle(frame), () => run(() => hooks.viewFrame?.(frame.frame_id))));
      renderTracks(timeline); renderEvents(timeline);
    }
    function renderTracks(timeline) {
      const trackDetails = node('details', content); trackDetails.open = state.trackOpen; trackDetails.ontoggle = () => { state.trackOpen = trackDetails.open; }; node('summary', trackDetails, '人物、对象与逐帧观察 · ' + timeline.tracks.length + '轨');
      const create = row(trackDetails), type = select(create, '新轨类型', V.ENUMS.entity_type, 'PERSON'), label = field(create, '新轨名称', 'text', '');
      button(create, '登记轨', () => run(() => saveTimeline(timeline, t => V.addTrack(t, {label: label.value.trim(), entity_type: type.value}), '已登记人物／对象轨', next => { state.trackId = next.tracks.at(-1).track_id; state.observationId = null; state.trackOpen = true; })));
      if (!timeline.tracks.length) return;
      const currentTrack = timeline.tracks.find(track => track.track_id === state.trackId) || timeline.tracks[0];
      const pick = select(row(trackDetails), '当前轨', timeline.tracks.map(track => [track.track_id, (track.label || track.track_id) + ' · ' + labels[track.entity_type]]), currentTrack.track_id);
      pick.onchange = () => { state.trackId = pick.value; state.observationId = null; render(); };
      const edit = node('div', trackDetails), name = field(edit, '轨名称', 'text', currentTrack.label), identity = select(edit, '身份状态', V.ENUMS.identity_status, currentTrack.identity_status);
      const identityFrames = checklist(edit, '身份依据帧', timeline.frames.map(frame => [frame.frame_id, frameTitle(frame)]), currentTrack.identity_evidence_frames);
      const identityReason = field(edit, '身份裁定理由', 'textarea', currentTrack.review_reason), trackUnknowns = field(edit, '轨未知项（每行一项）', 'textarea', currentTrack.unknowns.join('\n'));
      button(edit, '保存轨', () => run(() => saveTimeline(timeline, t => V.updateTrack(t, currentTrack.track_id, {label: name.value.trim(), identity_status: identity.value, identity_evidence_frames: identityFrames(), review_reason: identityReason.value, unknowns: lines(trackUnknowns)}), '已保存人物／对象轨')));
      const observations = node('details', trackDetails); observations.open = true; node('summary', observations, '逐帧观察 · ' + currentTrack.observations.length + '项');
      const observed = currentTrack.observations.find(item => item.observation_id === state.observationId) || null;
      const selector = select(row(observations), '观察记录', [['', '新观察'], ...currentTrack.observations.map(item => [item.observation_id, item.frame_id + ' · ' + (item.body_selector || item.image_selector || '待描述')])], observed?.observation_id || '');
      selector.onchange = () => { state.observationId = selector.value || null; state.trackId = currentTrack.track_id; render(); };
      const o = observed || {}, grid = node('div', observations);
      const f = select(grid, '观察帧', timeline.frames.map(frame => [frame.frame_id, frameTitle(frame)]), o.frame_id || timeline.frames[0].frame_id);
      const reference = select(grid, '参照系', V.ENUMS.reference_frame.map(key => [key, key === 'OBJECT' ? '对象参照' : labels[key]]), o.reference_frame || 'UNKNOWN');
      const body = field(grid, '身体部位（可空）', 'text', o.body_selector || ''), imageBody = field(grid, '画面部位描述（可空）', 'text', o.image_selector || '');
      const anatomical = select(grid, '解剖侧别', V.ENUMS.anatomical_side, o.anatomical_side || 'UNKNOWN'), imageSide = select(grid, '画面侧别', V.ENUMS.image_side, o.image_side || 'UNKNOWN');
      const basis = select(grid, '侧别依据', V.ENUMS.side_basis.filter(value => value !== 'SENSOR_MEASURED' || o.side_basis === value), o.side_basis || 'UNRESOLVED'), mirror = select(grid, '镜像', V.ENUMS.mirror_status, o.mirror_status || 'UNKNOWN');
      const visible = select(grid, '可见', [['', '未知'], ['true', '是'], ['false', '否']], o.visible == null ? '' : String(o.visible)), occlusion = select(grid, '遮挡', V.ENUMS.occlusion, o.occlusion || 'UNKNOWN');
      const object = select(grid, '关系对象', [['', '未指定'], ...timeline.tracks.filter(track => track.entity_type === 'OBJECT').map(track => [track.track_id, track.label || track.track_id])], o.object_target || '');
      const relation = field(grid, '关系候选', 'text', o.relation_candidate || ''), why = field(grid, '观察／侧别裁定理由', 'textarea', o.review_reason || ''), unknown = field(grid, '观察未知项（每行一项）', 'textarea', (o.unknowns || []).join('\n'));
      const sideFrames = checklist(grid, '侧别推知的证据帧', timeline.frames.map(frame => [frame.frame_id, frameTitle(frame)]), o.side_evidence_frames || []);
      button(grid, observed ? '保存观察' : '登记观察', () => run(() => {
        const data = {frame_id: f.value, reference_frame: reference.value, body_selector: body.value.trim() || null, image_selector: imageBody.value.trim() || null, anatomical_side: anatomical.value, image_side: imageSide.value, side_basis: basis.value, mirror_status: mirror.value, visible: visible.value === '' ? null : visible.value === 'true', occlusion: occlusion.value, object_target: object.value || null, relation_candidate: relation.value.trim() || null, review_reason: why.value, unknowns: lines(unknown), side_evidence_frames: sideFrames()};
        saveTimeline(timeline, t => observed ? V.updateObservation(t, currentTrack.track_id, observed.observation_id, data) : V.addObservation(t, currentTrack.track_id, data), '已保存逐帧观察', next => { state.trackId = currentTrack.track_id; state.observationId = observed?.observation_id || next.tracks.find(track => track.track_id === currentTrack.track_id).observations.at(-1).observation_id; });
      }));
    }
    function renderEvents(timeline) {
      const active = timeline.events.filter(event => event.lifecycle === 'ACTIVE');
      state.mergeIds = new Set([...state.mergeIds].filter(id => active.some(event => event.event_id === id)));
      const section = node('div', content); node('h4', section, '事件 · ' + active.length + '项');
      const actions = row(section); button(actions, '登记新事件', () => { state.newEvent = true; state.eventId = null; render(); });
      if (active.length) {
        const table = node('table', section); table.className = 'v2-timing-grid';
        const header = node('tr', node('thead', table)); ['合并', '事件', '状态', '描述'].forEach(title => node('th', header, title));
        const body = node('tbody', table);
        active.forEach(event => { const tr = node('tr', body), chosen = checkbox(node('td', tr), event.event_id, state.mergeIds.has(event.event_id));
          chosen.onchange = () => { if (chosen.checked) state.mergeIds.add(event.event_id); else state.mergeIds.delete(event.event_id); };
          button(node('td', tr), event.event_id, () => { state.eventId = event.event_id; state.newEvent = false; render(); });
          node('td', tr, labels[event.boundary_status]); node('td', tr, event.open_action_score || '待描述'); });
        const merger = row(section), mergeReason = field(merger, '合并理由', 'text', ''), allowGap = checkbox(merger, '允许保留未观察间隔', false);
        allowGap.disabled = !timeline.input_mode.startsWith('VIDEO');
        button(merger, '合并所选事件', () => run(() => saveTimeline(timeline, t => V.mergeEvents(t, [...state.mergeIds], {reason: mergeReason.value, allow_gap: allowGap.checked}), '已合并为待复核事件', next => { state.eventId = next.events.at(-1).event_id; state.newEvent = false; state.mergeIds.clear(); })));
      }
      const event = state.newEvent ? null : active.find(item => item.event_id === state.eventId) || active[0] || null;
      node('h4', section, event ? '编辑 ' + event.event_id : '新事件');
      const data = event || {}, kind = select(section, '事件类型', V.ENUMS.event_kind, data.event_kind || (timeline.input_mode === 'IMAGE_SINGLE_STATE' ? 'STATIC_STATE' : 'UNKNOWN'));
      const level = select(section, '证据等级', V.ENUMS.evidence_level, data.evidence_level || 'UNKNOWN');
      const description = field(section, '开放动作描述', 'textarea', data.open_action_score || ''), unknowns = field(section, '事件未知项（每行一项）', 'textarea', (data.unknowns || []).join('\n'));
      const video = timeline.input_mode.startsWith('VIDEO'), timing = row(section), start = field(timing, '事件开始 ms', 'number', data.start_ms, {min: 0, disabled: !video}), end = field(timing, '事件结束 ms', 'number', data.end_ms, {min: 0, disabled: !video});
      const evidence = checklist(section, '事件证据帧', timeline.frames.map(frame => [frame.frame_id, frameTitle(frame)]), data.evidence_frames || (timeline.frames.length === 1 ? [timeline.frames[0].frame_id] : []));
      const tracks = checklist(section, '参与人物／对象轨', timeline.tracks.map(track => [track.track_id, track.label || track.track_id]), data.track_ids || []);
      const review = field(section, '人工复核理由', 'textarea', data.review_reason || '');
      const payload = () => ({event_kind: kind.value, evidence_level: level.value, open_action_score: description.value, unknowns: lines(unknowns), start_ms: video ? number(start) : null, end_ms: video ? number(end) : null, evidence_frames: evidence(), track_ids: tracks()});
      const edit = t => event ? V.updateEvent(t, event.event_id, payload()) : V.addEvent(t, payload());
      const focus = next => { state.eventId = event?.event_id || next.events.at(-1).event_id; state.newEvent = false; };
      const controls = row(section);
      button(controls, '保存为待复核', () => run(() => saveTimeline(timeline, edit, '已保存待复核事件', focus)));
      button(controls, '保存并人工确认', () => run(() => saveTimeline(timeline, t => { const next = edit(t); return V.confirmEvent(next, event?.event_id || next.events.at(-1).event_id, {reason: review.value}); }, '已记录人工确认', focus)));
      button(controls, '拒绝事件', () => run(() => saveTimeline(timeline, t => V.rejectEvent(edit(t), event.event_id, {reason: review.value}), '已拒绝并保留来源事件', focus)), !event);
      if (event) {
        const split = row(section), splitReason = field(split, '拆分理由', 'text', '');
        const splitAt = video ? field(split, '拆分位置 ms', 'number', null, {min: 0}) : select(split, '后段首帧', event.evidence_frames.map(id => [id, frameTitle(timeline.frames.find(frame => frame.frame_id === id))]), event.evidence_frames[1] || '');
        button(split, '拆分已保存事件', () => run(() => {
          const options = {reason: splitReason.value};
          if (video) options.at_ms = number(splitAt);
          else { const ordered = [...event.evidence_frames].sort((a, b) => timeline.frames.find(frame => frame.frame_id === a).sequence_index - timeline.frames.find(frame => frame.frame_id === b).sequence_index), index = ordered.indexOf(splitAt.value); options.left_frames = ordered.slice(0, index); options.right_frames = ordered.slice(index); }
          saveTimeline(timeline, t => V.splitEvent(t, event.event_id, options), '已拆分为待复核事件', next => { state.eventId = next.events.at(-2).event_id; state.newEvent = false; });
        }), timeline.input_mode === 'IMAGE_SINGLE_STATE' || event.evidence_frames.length < 2);
      }
      if (timeline.events.some(item => item.lifecycle === 'SUPERSEDED')) {
        const history = node('details', section); node('summary', history, '事件修订来源');
        timeline.events.filter(item => item.lifecycle === 'SUPERSEDED').forEach(item => node('p', history, item.event_id + ' → ' + item.superseded_by.join('、') + ' · ' + (item.open_action_score || '未命名事件')));
      }
    }
    render(); return {element: details, refresh: render};
  }
  function focus(ctx,timelineId,eventId){const projectId=ctx.getProject()?.project_id||null,old=views.get(ctx),state=old&&old.projectId===projectId?old:{projectId,trackOpen:false,trackId:null,observationId:null,newEvent:false,mergeIds:new Set(),message:''};state.open=true;state.timelineId=timelineId;state.eventId=eventId||null;views.set(ctx,state);}
  return Object.freeze({mount,focus});
});
