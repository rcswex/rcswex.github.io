(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.TriAxisMediaProvenance = api;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const VERSION = '2.0.0-media-provenance.1';
  const TIME_EPSILON_MS = 1e-6; // Numeric round-off only; never a frame-sized seek allowance.
  const own = (value, key) => value && Object.prototype.hasOwnProperty.call(value, key);
  const text = value => typeof value === 'string' && value.trim() ? value.trim() : null;
  function canonicalHash(value) {
    const valueText = text(value);
    return valueText && /^(?:sha256:)?[a-f0-9]{64}$/i.test(valueText)
      ? 'sha256:' + valueText.replace(/^sha256:/i, '').toLowerCase() : null;
  }
  function matchSource(expectedSourceId, actualHash) {
    const expectedHash = canonicalHash(expectedSourceId), actual = canonicalHash(actualHash);
    const status = !expectedHash || !actual ? 'UNVERIFIABLE' : expectedHash === actual ? 'MATCH' : 'MISMATCH';
    return {status, ok: status === 'MATCH', reason: status === 'MATCH' ? '原文件SHA-256匹配' : status === 'MISMATCH' ? '原文件SHA-256不一致' : '缺少有效的原文件SHA-256，不能按文件名认定身份', expectedHash, actualHash: actual};
  }
  function readAlias(value, ...keys) {
    for (const key of keys) if (own(value, key)) return value[key];
    return undefined;
  }
  function normaliseRef(value, skipHistory = false) {
    const issues = [], ref = {}, input = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    if (input !== value) issues.push({code: 'INVALID_FRAME_RECORD', field: null});
    const aliases = {id: 'frame_id', source_id: 'sourceId', filename: 'filename', timestamp_kind: 'timestampKind', source_mime: 'sourceMime'};
    for (const [field, alias] of Object.entries(aliases)) {
      const raw = readAlias(input, field, alias); ref[field] = text(raw);
      if (raw != null && !ref[field]) issues.push({code: 'INVALID_TEXT_FIELD', field});
    }
    const sourceHash = canonicalHash(ref.source_id);
    if (sourceHash) ref.source_id = sourceHash;
    else issues.push({code: ref.source_id ? 'UNVERIFIABLE_SOURCE_ID' : 'MISSING_SOURCE_ID', field: 'source_id'});
    if (!ref.id) issues.push({code: 'MISSING_FRAME_ID', field: 'id'});
    const numbers = {time_ms: 'timeMs', requested_time_ms: 'requestedTimeMs', width: 'width', height: 'height', source_size: 'sourceSize', timestamp_error_ms: 'timestampErrorMs', source_frame_number: 'sourceFrameNumber'};
    for (const [field, alias] of Object.entries(numbers)) {
      const raw = readAlias(input, field, alias, field === 'time_ms' ? 'decoded_timestamp_ms' : field === 'requested_time_ms' ? 'requested_timestamp_ms' : field === 'source_frame_number' ? 'original_frame_number' : field), dimensions = field === 'width' || field === 'height';
      // Actual minus requested frame time is signed; neither observation itself may be negative.
      const valid = typeof raw === 'number' && Number.isFinite(raw) && (field === 'timestamp_error_ms' || raw >= 0) && (!dimensions || (raw > 0 && Number.isInteger(raw))) && (!['source_size', 'source_frame_number'].includes(field) || Number.isSafeInteger(raw));
      ref[field] = valid ? raw : null;
      if (raw != null && !valid) issues.push({code: 'INVALID_NUMBER_FIELD', field});
    }
    const rawHash = readAlias(input, 'frame_sha256', 'frameSha256', 'image_hash');
    ref.frame_sha256 = canonicalHash(rawHash);
    if (rawHash != null && !ref.frame_sha256) issues.push({code: 'INVALID_FRAME_HASH', field: 'frame_sha256'});
    if (ref.timestamp_kind === 'STILL_IMAGE' && (ref.time_ms !== null || ref.requested_time_ms !== null)) issues.push({code: 'STILL_IMAGE_HAS_TIME', field: 'time_ms'});
    if (ref.timestamp_kind === 'DECODED_PRESENTATION_TIME' && ref.time_ms === null) issues.push({code: 'MISSING_DECODED_TIME', field: 'time_ms'});
    if (input.provenance_status === 'CONFLICT') { ref.provenance_status = 'CONFLICT'; issues.push({code: 'CONFLICTING_REGISTRATION', field: null}); }
    if (input.provenance_status === 'INVALID') { ref.provenance_status = 'INVALID'; issues.push({code: 'INVALID_REGISTRATION', field: null}); }
    if (!skipHistory) {
      const ids = readAlias(input, 'frame_ids', 'frameIds'); ref.frame_ids = [];
      if (ids != null) { if (!Array.isArray(ids) || ids.some(id => !text(id))) issues.push({code: 'INVALID_FRAME_HISTORY', field: 'frame_ids'}); else ref.frame_ids = [...new Set(ids.map(text))]; }
      for (const [key, camel] of [['requested_timestamps_ms', 'requestedTimesMs'], ['decoded_timestamps_ms', 'decodedTimesMs']]) {
        const times = readAlias(input, key, camel); ref[key] = [];
        if (times != null) {
          if (!Array.isArray(times) || times.some(time => typeof time !== 'number' || !Number.isFinite(time) || time < 0)) issues.push({code: 'INVALID_FRAME_HISTORY', field: key});
          else { ref[key] = [...new Set(times)].sort((a, b) => a - b); if (key === 'decoded_timestamps_ms' && ref[key].some(time => ref.timestamp_kind !== 'DECODED_PRESENTATION_TIME' || ref.time_ms === null || Math.abs(ref.time_ms - time) > TIME_EPSILON_MS)) issues.push({code: 'INVALID_FRAME_HISTORY', field: key}); }
        }
      }
      const rows = readAlias(input, 'request_provenance', 'requestProvenance'); ref.request_provenance = [];
      if (rows != null && !Array.isArray(rows)) issues.push({code: 'INVALID_REQUEST_PROVENANCE', field: 'request_provenance'});
      (Array.isArray(rows) ? rows : []).forEach((row, requestIndex) => {
        const normalized = normaliseRef(row, true), r = normalized.ref;
        normalized.issues.forEach(issue => issues.push({code: 'INVALID_REQUEST_PROVENANCE', field: issue.field, reason: issue.code, requestIndex}));
        if (canonicalHash(r.source_id) !== canonicalHash(ref.source_id) || r.time_ms !== null && (r.timestamp_kind !== 'DECODED_PRESENTATION_TIME' || ref.time_ms === null || Math.abs(r.time_ms - ref.time_ms) > TIME_EPSILON_MS)) issues.push({code: 'INVALID_REQUEST_PROVENANCE', field: 'source_id/time_ms', requestIndex});
        for (const key of ['frame_sha256', 'width', 'height']) if (r[key] !== null && ref[key] !== null && r[key] !== ref[key]) issues.push({code: 'INVALID_REQUEST_PROVENANCE', field: key, requestIndex});
        ref.request_provenance.push({frame_id: r.id, source_id: r.source_id, requested_timestamp_ms: r.requested_time_ms, decoded_timestamp_ms: r.time_ms,
          timestamp_error_ms: r.timestamp_error_ms, timestamp_kind: r.timestamp_kind, image_hash: r.frame_sha256, source_frame_number: r.source_frame_number, width: r.width, height: r.height});
      });
    }
    return {ref, issues};
  }
  function compareFrame(value, decoded) {
    const registration = normaliseRef(value), ref = registration.ref;
    const actualValue = decoded && typeof decoded === 'object' ? decoded : {};
    const actualSource = own(actualValue, 'sourceHash') ? actualValue.sourceHash : readAlias(actualValue, 'source_id', 'sourceId');
    const source = matchSource(ref.source_id, actualSource);
    const actual = normaliseRef({...actualValue, id: readAlias(actualValue, 'id', 'id') || ref.id, source_id: actualSource});
    const result = {status: 'UNVERIFIABLE', ok: false, reason: '', sourceStatus: source.status, timestampStatus: 'UNVERIFIABLE', frameHashStatus: ref.frame_sha256 ? 'UNVERIFIABLE' : 'NOT_REGISTERED', expectedTimeMs: ref.time_ms, actualTimeMs: actual.ref.time_ms, issues: registration.issues.concat(actual.issues)};
    function finish(status, reason) { result.status = status; result.ok = status === 'REVIEWABLE'; result.reason = reason; return result; }
    if (ref.provenance_status === 'CONFLICT') return finish('MISMATCH', '来源登记存在冲突，不能据单个记录回查');
    if (ref.provenance_status === 'INVALID') return finish('UNVERIFIABLE', '来源登记含无效字段，不能当作未登记的旧记录');
    if (source.status !== 'MATCH') return finish(source.status === 'MISMATCH' ? 'MISMATCH' : 'UNVERIFIABLE', source.reason);
    if (registration.issues.some(issue => ['INVALID_FRAME_HASH', 'STILL_IMAGE_HAS_TIME', 'INVALID_NUMBER_FIELD', 'INVALID_FRAME_HISTORY', 'INVALID_REQUEST_PROVENANCE'].includes(issue.code)) || actual.issues.some(issue => ['INVALID_FRAME_HASH', 'STILL_IMAGE_HAS_TIME', 'INVALID_NUMBER_FIELD', 'INVALID_FRAME_HISTORY', 'INVALID_REQUEST_PROVENANCE'].includes(issue.code))) return finish('UNVERIFIABLE', '来源匹配，但帧登记或解码字段无效');
    if (ref.timestamp_kind === 'STILL_IMAGE') {
      if (actual.ref.timestamp_kind !== 'STILL_IMAGE') return finish('MISMATCH', '登记为静态图像，回查类型不一致');
      result.timestampStatus = 'NOT_APPLICABLE';
    } else if (ref.timestamp_kind === 'DECODED_PRESENTATION_TIME') {
      if (actual.ref.timestamp_kind !== 'DECODED_PRESENTATION_TIME' || ref.time_ms === null || actual.ref.time_ms === null) return finish('UNVERIFIABLE', '原文件匹配，但缺少实际解码帧时间；请求时间不能替代');
      if (Math.abs(ref.time_ms - actual.ref.time_ms) > TIME_EPSILON_MS) { result.timestampStatus = 'MISMATCH'; return finish('MISMATCH', '原文件匹配，但实际解码帧时间不一致'); }
      result.timestampStatus = 'MATCH';
    } else return finish('UNVERIFIABLE', '原文件匹配，但原登记没有可核查的实际帧时间');
    if (ref.frame_sha256) {
      if (!actual.ref.frame_sha256) return finish('UNVERIFIABLE', '原文件及帧时间匹配，但未提供已登记派生帧的核验值');
      if (actual.ref.frame_sha256 !== ref.frame_sha256) { result.frameHashStatus = 'MISMATCH'; return finish('MISMATCH', '原文件匹配，但派生帧SHA-256不一致'); }
      result.frameHashStatus = 'MATCH';
    }
    for (const field of ['width', 'height']) {
      if (ref[field] !== null && actual.ref[field] !== null && ref[field] !== actual.ref[field]) return finish('MISMATCH', '派生帧尺寸与登记不一致');
    }
    return finish('REVIEWABLE', ref.frame_sha256 ? '原文件、帧定位和派生帧核验一致' : '原文件匹配，派生帧未登记');
  }
  function collect(project) {
    const sources = [], frames = [], unitRefs = [], issues = [], sourceMap = new Map(), frameMap = new Map();
    const score = project && typeof project === 'object' && project.score;
    if (!score || typeof score !== 'object') return {sources, frames, unitRefs, issues: [{code: 'MISSING_SCORE'}]};
    const sentences = Array.isArray(score.sentences) ? score.sentences : [];
    if (!Array.isArray(score.sentences)) issues.push({code: 'INVALID_SENTENCE_LIST'});
    const groups = sentences.map((sentence, index) => ({sentence, index, draft: false}));
    if (score.draft && typeof score.draft === 'object') groups.push({sentence: score.draft, index: null, draft: true});
    const unitIds = new Map();
    function addIssue(target, issue) { target.issues.push(issue); issues.push(issue); }
    function mergeMetadata(target, ref, field) {
      const mapped = field === 'source_size' ? 'sourceSize' : 'sourceMime', value = ref[field];
      if (value == null) return;
      if (target[mapped] == null) target[mapped] = value;
      else if (target[mapped] !== value) { target.status = 'CONFLICT'; addIssue(target, {code: 'CONFLICTING_SOURCE_METADATA', sourceId: target.sourceId, field}); }
    }
    function registerFrame(value, link, fallback) {
      const normal = normaliseRef(value), ref = normal.ref, sourceHash = canonicalHash(ref.source_id);
      const sourceKey = sourceHash || (ref.source_id ? 'unverified:' + ref.source_id : 'missing:' + fallback);
      let source = sourceMap.get(sourceKey);
      if (!source) { source = {key: sourceKey, sourceId: ref.source_id, sourceHash, status: sourceHash ? 'VERIFIABLE' : 'UNVERIFIABLE', filenames: [], sourceSize: null, sourceMime: null, frameKeys: [], frames: [], unitRefs: [], issues: []}; sourceMap.set(sourceKey, source); sources.push(source); }
      if (ref.filename && !source.filenames.includes(ref.filename)) source.filenames.push(ref.filename);
      mergeMetadata(source, ref, 'source_size'); mergeMetadata(source, ref, 'source_mime');
      const frameKey = JSON.stringify([sourceKey, ref.id || 'missing:' + fallback]);
      let frame = frameMap.get(frameKey);
      if (!frame) { frame = {key: frameKey, sourceId: ref.source_id, frameId: ref.id, ref: JSON.parse(JSON.stringify(ref)), unitRefs: [], status: sourceHash && ref.id && (ref.timestamp_kind === 'STILL_IMAGE' || ref.timestamp_kind === 'DECODED_PRESENTATION_TIME' && ref.time_ms !== null) && !normal.issues.length ? 'REGISTERED' : 'INCOMPLETE', issues: [], variants: [], evidenceRoles: []}; frameMap.set(frameKey, frame); frames.push(frame); source.frameKeys.push(frameKey); source.frames.push(frame); }
      const variant = JSON.parse(JSON.stringify(ref));
      if (!frame.variants.some(existing => JSON.stringify(existing) === JSON.stringify(variant))) frame.variants.push(variant);
      // Names/requested seeks are descriptive. Actual identity/position/bytes must agree.
      for (const field of ['timestamp_kind', 'time_ms', 'frame_sha256', 'width', 'height']) {
        if (ref[field] != null && frame.ref[field] != null && ref[field] !== frame.ref[field]) { frame.status = 'CONFLICT'; addIssue(frame, {code: 'CONFLICTING_FRAME_REGISTRATION', sourceId: ref.source_id, frameId: ref.id, field}); }
        else if (frame.ref[field] == null && ref[field] != null) frame.ref[field] = ref[field];
      }
      normal.issues.forEach(issue => addIssue(frame, {...issue, ...link}));
      if (normal.issues.some(issue => ['INVALID_FRAME_HASH', 'INVALID_NUMBER_FIELD', 'STILL_IMAGE_HAS_TIME', 'INVALID_FRAME_RECORD', 'INVALID_REGISTRATION', 'INVALID_FRAME_HISTORY', 'INVALID_REQUEST_PROVENANCE'].includes(issue.code))) frame.ref.provenance_status = 'INVALID';
      for (const key of ['frame_ids', 'requested_timestamps_ms', 'decoded_timestamps_ms']) frame.ref[key] = [...new Set([...(frame.ref[key] || []), ...(ref[key] || [])])];
      for (const key of ['requested_timestamps_ms', 'decoded_timestamps_ms']) frame.ref[key].sort((a, b) => a - b);
      const requestKeys = new Set((frame.ref.request_provenance || []).map(row => JSON.stringify(row)));
      for (const row of ref.request_provenance || []) { const key = JSON.stringify(row); if (!requestKeys.has(key)) { frame.ref.request_provenance.push({...row}); requestKeys.add(key); } }
      const role = link.evidenceRole || 'SCORE_PROVENANCE';
      if (!frame.evidenceRoles.includes(role)) frame.evidenceRoles.push(role);
      if (link.timelineId !== undefined) frame.materialRegistration = true;
      frame.unitRefs.push(link); source.unitRefs.push({...link, frameKey}); unitRefs.push({...link, frameKey, sourceKey});
      return {source, frame};
    }
    groups.forEach(({sentence, index, draft}) => {
      if (!sentence || !Array.isArray(sentence.units)) { issues.push({code: 'INVALID_UNIT_LIST', sentenceIndex: index, draft}); return; }
      sentence.units.forEach((unit, unitIndex) => {
        if (!unit || typeof unit !== 'object') { issues.push({code: 'INVALID_UNIT', sentenceIndex: index, unitIndex, draft}); return; }
        const provenance = unit.translation_provenance;
        if (!provenance) return;
        const sentenceId = text(sentence.id), unitId = text(unit.id);
        const position = {sentenceId, unitId, sentenceIndex: index, unitIndex, draft};
        if (!unitId) issues.push({code: 'MISSING_STABLE_UNIT_ID', ...position});
        else if (unitIds.has(unitId)) issues.push({code: 'DUPLICATE_STABLE_UNIT_ID', ...position});
        else unitIds.set(unitId, position);
        if (!draft && !sentenceId) issues.push({code: 'MISSING_STABLE_SENTENCE_ID', ...position});
        if (!Array.isArray(provenance.alignment)) { issues.push({code: 'INVALID_ALIGNMENT_LIST', ...position}); return; }
        provenance.alignment.forEach((alignment, alignmentIndex) => {
          if (!alignment || !Array.isArray(alignment.frame_refs)) {
            if (alignment && alignment.frame_refs == null) return; // Text-only provenance.
            issues.push({code: 'INVALID_FRAME_REF_LIST', ...position, alignmentIndex}); return;
          }
          alignment.frame_refs.forEach((value, frameIndex) => {
            const link = {...position, alignmentIndex, frameIndex};
            const fallback = (draft ? 'draft' : 'sentence:' + index) + ':unit:' + unitIndex + ':alignment:' + alignmentIndex + ':frame:' + frameIndex;
            registerFrame(value, link, fallback);
          });
        });
      });
    });
    const timelines = project?.materials?.translationWorkspace?.visualTimelines;
    if (timelines != null && !Array.isArray(timelines)) issues.push({code: 'INVALID_VISUAL_TIMELINE_LIST'});
    const timelineIds = new Set();
    (Array.isArray(timelines) ? timelines : []).forEach((timeline, timelineIndex) => {
      if (!timeline || typeof timeline !== 'object' || Array.isArray(timeline)) { issues.push({code: 'INVALID_VISUAL_TIMELINE', timelineIndex}); return; }
      const timelineId = text(timeline.timeline_id), duplicateTimeline = timelineId && timelineIds.has(timelineId);
      if (!timelineId || duplicateTimeline) issues.push({code: duplicateTimeline ? 'DUPLICATE_TIMELINE_ID' : 'MISSING_TIMELINE_ID', timelineIndex, timelineId});
      if (timelineId) timelineIds.add(timelineId);
      if (!Array.isArray(timeline.frames)) { issues.push({code: 'INVALID_TIMELINE_FRAME_LIST', timelineIndex, timelineId}); return; }
      const eventLinks = new Map(), eventIds = new Set(), knownFrameIds = new Set(timeline.frames.map(frame => text(frame?.frame_id)).filter(Boolean));
      if (timeline.events != null && !Array.isArray(timeline.events)) issues.push({code: 'INVALID_TIMELINE_EVENT_LIST', timelineIndex, timelineId});
      (Array.isArray(timeline.events) ? timeline.events : []).forEach((event, eventIndex) => {
        if (!event || typeof event !== 'object' || Array.isArray(event)) { issues.push({code: 'INVALID_TIMELINE_EVENT', timelineId, eventIndex}); return; }
        const eventId = text(event.event_id);
        if (!eventId || eventIds.has(eventId)) issues.push({code: eventId ? 'DUPLICATE_EVENT_ID' : 'MISSING_EVENT_ID', timelineId, eventIndex, eventId});
        if (eventId) eventIds.add(eventId);
        if (!Array.isArray(event.evidence_frames)) { issues.push({code: 'INVALID_EVENT_EVIDENCE_LIST', timelineId, eventId, eventIndex}); return; }
        event.evidence_frames.forEach(frameIdValue => {
          const frameId = text(frameIdValue);
          if (!frameId || !knownFrameIds.has(frameId)) { issues.push({code: 'UNKNOWN_EVENT_EVIDENCE_FRAME', timelineId, eventId, frameId}); return; }
          if (!eventLinks.has(frameId)) eventLinks.set(frameId, []);
          eventLinks.get(frameId).push({eventId, eventIndex, boundaryStatus: text(event.boundary_status), lifecycle: text(event.lifecycle), evidenceRole: 'EVENT_DRAFT_EVIDENCE'});
        });
      });
      const seenFrameIds = new Set();
      timeline.frames.forEach((value, frameIndex) => {
        const valid = value && typeof value === 'object' && !Array.isArray(value), frameId = valid ? text(value.frame_id) : null;
        if (frameId && seenFrameIds.has(frameId)) issues.push({code: 'DUPLICATE_TIMELINE_FRAME_ID', timelineId, frameId, frameIndex});
        if (frameId) seenFrameIds.add(frameId);
        // Explicit projection keeps damaged raw values visible to normaliseRef, never reclassifies them as missing legacy fields.
        const ref = valid ? {id: value.frame_id, source_id: value.source_id, filename: value.filename, source_size: value.source_size, source_mime: value.source_mime,
          time_ms: value.decoded_timestamp_ms, requested_time_ms: value.requested_timestamp_ms, timestamp_error_ms: value.timestamp_error_ms,
          timestamp_kind: value.timestamp_kind, frame_sha256: value.image_hash, width: value.width, height: value.height, provenance_status: value.provenance_status,
          frame_ids: value.frame_ids, requested_timestamps_ms: value.requested_timestamps_ms, decoded_timestamps_ms: value.decoded_timestamps_ms, request_provenance: value.request_provenance} : value;
        const links = eventLinks.get(frameId) || [{eventId: null, eventIndex: null, boundaryStatus: null, lifecycle: null, evidenceRole: 'MATERIAL_ONLY'}];
        links.forEach(eventLink => registerFrame(ref, {sentenceId: null, unitId: null, sentenceIndex: null, unitIndex: null, draft: true,
          origin: 'VISUAL_TIMELINE', timelineId, timelineIndex, frameIndex, ...eventLink}, 'timeline:' + timelineIndex + ':frame:' + frameIndex));
      });
    });
    for (const source of sources) for (const frame of source.frames) {
      if (source.status === 'CONFLICT' || frame.status === 'CONFLICT') { frame.status = 'CONFLICT'; frame.ref.provenance_status = 'CONFLICT'; }
    }
    return {sources, frames, unitRefs, issues};
  }
  return Object.freeze({VERSION, TIME_EPSILON_MS, canonicalHash, matchSource, compareFrame, collect});
});
