(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.TriAxisMediaSampling = api;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const VERSION = '2.0.0-media-sampling.1';
  const MAX_FRAMES = 10000, MAX_RASTER_PIXELS = 65536;
  const validNumber = value => typeof value === 'number' && Number.isFinite(value);
  const has = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
  function field(value, names) { for (const name of names) if (has(value, name)) return value[name]; return null; }
  function hash(value) { return typeof value === 'string' && /^(?:sha256:)?[a-f0-9]{64}$/i.test(value.trim()) ? 'sha256:' + value.trim().replace(/^sha256:/i, '').toLowerCase() : null; }
  function sourceHash(frame) { return hash(field(frame, ['sourceHash', 'sourceId', 'source_id', 'media_hash'])); }
  function actualTime(frame) { return field(frame, ['timeMs', 'decoded_timestamp_ms', 'time_ms']); }
  function requestedTime(frame) { return field(frame, ['requestedTimeMs', 'requested_timestamp_ms', 'requested_time_ms']); }
  function kind(frame) { return field(frame, ['timestampKind', 'timestamp_kind']); }
  function verified(frame) { return kind(frame) === 'DECODED_PRESENTATION_TIME' && validNumber(actualTime(frame)) && actualTime(frame) >= 0; }
  function failure(code, message, extra) { return Object.assign({ok: false, code, message}, extra || {}); }
  function validLimit(value) { return Number.isInteger(value) && value >= 1 && value <= MAX_FRAMES; }
  function validateFrames(frames) {
    if (!Array.isArray(frames) || frames.length > MAX_FRAMES) return failure('INVALID_FRAMES', '帧列表无效或超过纯核处理上限');
    for (let index = 0; index < frames.length; index++) {
      const frame = frames[index];
      if (!frame || typeof frame !== 'object' || Array.isArray(frame)) return failure('INVALID_FRAME', '帧记录应为对象', {index});
      for (const value of [actualTime(frame), requestedTime(frame)]) if (value != null && (!validNumber(value) || value < 0)) return failure('INVALID_TIMESTAMP', '帧时间必须是非负有限毫秒数或空值', {index});
      if (kind(frame) === 'DECODED_PRESENTATION_TIME' && !verified(frame)) return failure('MISSING_DECODED_TIME', '已核实帧必须保留真实解码时间', {index});
      for (const name of ['requestedTimesMs', 'decodedTimesMs']) if (frame[name] != null && (!Array.isArray(frame[name]) || frame[name].some(value => !validNumber(value) || value < 0))) return failure('INVALID_TIME_HISTORY', '历史时间列表包含无效时间', {index, field: name});
      if (frame.requestProvenance != null && (!Array.isArray(frame.requestProvenance) || frame.requestProvenance.some(record => !record || typeof record !== 'object' || Array.isArray(record)))) return failure('INVALID_REQUEST_HISTORY', '请求来源列表无效', {index});
      for (const record of frame.requestProvenance || []) {
        for (const value of [actualTime(record), requestedTime(record)]) if (value != null && (!validNumber(value) || value < 0)) return failure('INVALID_REQUEST_HISTORY', '请求来源包含无效时间', {index});
        if (sourceHash(record) && sourceHash(frame) && sourceHash(record) !== sourceHash(frame)) return failure('CONFLICTING_REQUEST_SOURCE', '帧请求来源的媒体指纹互相矛盾', {index});
      }
    }
    return {ok: true};
  }
  const uniqueNumbers = values => [...new Set(values.filter(value => validNumber(value) && value >= 0))].sort((a, b) => a - b);
  function requestedTimes(frame) {
    return uniqueNumbers([requestedTime(frame), ...(frame.requestedTimesMs || []), ...(frame.requestProvenance || []).map(requestedTime)]);
  }
  function planRefinement(options = {}) {
    const {frames = [], startMs, endMs, intervalMs, minIntervalMs, durationMs, maxFrames = 48} = options;
    const check = validateFrames(frames); if (!check.ok) return check;
    if (![startMs, endMs, intervalMs, minIntervalMs, durationMs].every(validNumber) || durationMs <= 0 || startMs < 0 || endMs <= startMs || endMs > durationMs || intervalMs <= 0 || minIntervalMs <= 0) return failure('INVALID_RANGE', '范围、媒体时长和间隔必须有效，且满足0≤开始<结束≤时长');
    if (intervalMs < minIntervalMs) return failure('BELOW_MIN_INTERVAL', '本轮间隔不能小于用户设定的最小间隔');
    if (!validLimit(maxFrames)) return failure('INVALID_FRAME_LIMIT', '帧上限必须为1—10000之间的整数');
    if (frames.length > maxFrames) return failure('EXISTING_LIMIT_EXCEEDED', '既有帧已超过上限；保留原帧并拒绝继续取帧', {existingFrameCount: frames.length, maxFrames});
    const explicitSource = options.sourceHash == null ? null : hash(options.sourceHash);
    if (options.sourceHash != null && !explicitSource) return failure('INVALID_SOURCE_HASH', '指定媒体身份必须是完整SHA-256');
    const sources = [...new Set(frames.map(sourceHash).filter(Boolean))];
    if (!explicitSource && sources.length > 1) return failure('AMBIGUOUS_SOURCE', '存在多个媒体来源，请明确本轮取帧的媒体指纹');
    const source = explicitSource || sources[0] || null;
    const relevant = frames.filter(frame => source ? sourceHash(frame) === source : !sourceHash(frame));
    const previousRequests = new Set(relevant.flatMap(requestedTimes));
    const count = Math.ceil((endMs - startMs) / intervalMs);
    if (!Number.isSafeInteger(count) || count > MAX_FRAMES) return failure('PLAN_TOO_LARGE', '本轮请求网格超过10000个时刻；请缩小范围或增大间隔', {maximumRequests: MAX_FRAMES});
    const requestTimesMs = [], skippedRequestTimesMs = [];
    for (let index = 0; index < count; index++) {
      const time = startMs + index * intervalMs;
      if (!(time < endMs && time < durationMs)) continue; // Half-open window; no request past the source end.
      if (index && time <= startMs + (index - 1) * intervalMs) return failure('TIME_PRECISION_LIMIT', '间隔小于当前时间数量级可分辨的精度');
      (previousRequests.has(time) ? skippedRequestTimesMs : requestTimesMs).push(time);
    }
    const projectedMaximumFrameCount = frames.length + requestTimesMs.length;
    if (projectedMaximumFrameCount > maxFrames) return failure('FRAME_LIMIT_EXCEEDED', '保留既有帧后，本轮新请求可能超过帧上限；请缩小范围或增大间隔', {existingFrameCount: frames.length, newRequestCount: requestTimesMs.length, projectedMaximumFrameCount, maxFrames});
    return {ok: true, code: requestTimesMs.length ? 'READY' : 'NO_NEW_REQUESTS', message: requestTimesMs.length ? '局部取帧计划已生成' : '所选网格已请求过；没有新增时刻',
      sourceHash: source, startMs, endMs, intervalMs, minIntervalMs, durationMs, maxFrames, requestTimesMs, skippedRequestTimesMs,
      existingFrameCount: frames.length, projectedMaximumFrameCount, canRefineFurther: intervalMs > minIntervalMs,
      sourceFrameLimit: 'NOT_INFERRED', evidenceImprovement: 'HUMAN_REVIEW_REQUIRED'};
  }
  function requestRecord(frame) {
    const actual = verified(frame) ? actualTime(frame) : null, requested = requestedTime(frame);
    return {id: frame.id == null ? null : frame.id, sourceId: sourceHash(frame), requestedTimeMs: requested, timeMs: actual,
      timestampKind: kind(frame), timestampErrorMs: actual !== null && requested !== null ? actual - requested : null,
      frameSha256: field(frame, ['frameSha256', 'frame_sha256']),
      sourceFrameNumber: field(frame, ['sourceFrameNumber', 'source_frame_number', 'original_frame_number', 'frameNumber']),
      width: validNumber(frame.width) ? frame.width : null, height: validNumber(frame.height) ? frame.height : null};
  }
  function history(frame) {
    const rows = (frame.requestProvenance || []).map(record => ({...record})), primary = requestRecord(frame);
    if (!rows.some(record => JSON.stringify(record) === JSON.stringify(primary))) rows.push(primary);
    return rows;
  }
  function withHistory(frame) {
    const rows = history(frame), actual = verified(frame) ? actualTime(frame) : null;
    return {...frame, frameIds: [...new Set([...(frame.frameIds || []), frame.id].filter(value => typeof value === 'string'))],
      requestedTimesMs: requestedTimes(frame), decodedTimesMs: uniqueNumbers([...(frame.decodedTimesMs || []), actual]), requestProvenance: rows};
  }
  function conflict(a, b) {
    const aHash = hash(field(a, ['frameSha256', 'frame_sha256'])), bHash = hash(field(b, ['frameSha256', 'frame_sha256']));
    if (aHash && bHash && aHash !== bHash) return 'CONFLICTING_DECODED_FRAME_HASH';
    for (const name of ['width', 'height']) if (validNumber(a[name]) && validNumber(b[name]) && a[name] !== b[name]) return 'CONFLICTING_DECODED_DIMENSIONS';
    return null;
  }
  function mergeFrames(oldFrames, newFrames, options = {}) {
    for (const frames of [oldFrames, newFrames]) { const check = validateFrames(frames); if (!check.ok) return check; }
    const maxFrames = options.maxFrames == null ? MAX_FRAMES : options.maxFrames;
    if (!validLimit(maxFrames)) return failure('INVALID_FRAME_LIMIT', '帧上限必须为1—10000之间的整数');
    if (oldFrames.length + newFrames.length > MAX_FRAMES) return failure('MERGE_TOO_LARGE', '合并输入超过10000帧处理上限');
    const frames = [], map = new Map(), issues = []; let mergedCount = 0, addedCount = 0, inputIndex = 0;
    for (const incoming of oldFrames.concat(newFrames)) {
      const isNew = inputIndex++ >= oldFrames.length;
      const frame = withHistory(incoming), source = sourceHash(frame);
      const key = source && verified(frame) ? source + ':' + actualTime(frame) : null;
      let match = null;
      if (key) for (const index of map.get(key) || []) {
        const code = conflict(frames[index], frame);
        if (!code) { match = index; break; }
        issues.push({code, sourceHash: source, timeMs: actualTime(frame), frameIds: [frames[index].id, frame.id]});
      }
      if (match === null) {
        if (key) { if (!map.has(key)) map.set(key, []); map.get(key).push(frames.length); }
        frames.push(frame); if (isNew) addedCount++; continue;
      }
      const target = frames[match]; mergedCount++;
      target.frameIds = [...new Set(target.frameIds.concat(frame.frameIds))];
      target.requestedTimesMs = uniqueNumbers(target.requestedTimesMs.concat(frame.requestedTimesMs));
      target.decodedTimesMs = uniqueNumbers(target.decodedTimesMs.concat(frame.decodedTimesMs));
      const rowKeys = new Set(target.requestProvenance.map(row => JSON.stringify(row)));
      frame.requestProvenance.forEach(row => { const identity = JSON.stringify(row); if (!rowKeys.has(identity)) { target.requestProvenance.push(row); rowKeys.add(identity); } });
    }
    if (frames.length > maxFrames) return failure('FRAME_LIMIT_EXCEEDED', '合并后仍超过帧上限；不丢弃任何既有帧', {existingFrameCount: oldFrames.length, mergedFrameCount: frames.length, maxFrames});
    return {ok: true, frames, inputFrameCount: oldFrames.length + newFrames.length, mergedCount, addedCount, issues};
  }
  function readRaster(raster) {
    if (!raster || !Number.isInteger(raster.width) || !Number.isInteger(raster.height) || raster.width < 1 || raster.height < 1 || raster.width * raster.height > MAX_RASTER_PIXELS) return failure('INVALID_RASTER', '比较缩略图尺寸必须有效且不超过65536像素');
    const pixels = raster.width * raster.height, data = raster.data, channels = raster.channels == null && data ? data.length / pixels : raster.channels;
    if (![1, 3, 4].includes(channels) || !(Array.isArray(data) || ArrayBuffer.isView(data)) || data.length !== pixels * channels) return failure('INVALID_RASTER_DATA', '缩略图应包含同尺寸灰度、RGB或RGBA数值数组');
    for (const value of data) if (!validNumber(value) || value < 0 || value > 255) return failure('INVALID_RASTER_VALUE', '缩略图通道值必须在0—255之间');
    return {ok: true, width: raster.width, height: raster.height, channels, pixels, data};
  }
  function frameDifference(a, b) {
    const left = readRaster(a), right = readRaster(b);
    if (!left.ok) return left; if (!right.ok) return right;
    if (left.width !== right.width || left.height !== right.height || left.channels !== right.channels) return failure('RASTER_SHAPE_MISMATCH', '帧差比较需要相同尺寸和通道布局');
    const effectiveChannels = left.channels === 4 ? 3 : left.channels; let sum = 0;
    for (let pixel = 0; pixel < left.pixels; pixel++) for (let channel = 0; channel < effectiveChannels; channel++) sum += Math.abs(left.data[pixel * left.channels + channel] - right.data[pixel * right.channels + channel]);
    return {ok: true, score: sum / (255 * left.pixels * effectiveChannels), metric: 'MEAN_ABSOLUTE_CHANNEL_DIFFERENCE_V1', normalizedRange: [0, 1],
      width: left.width, height: left.height, sampleCount: left.pixels, channels: left.channels, alpha: left.channels === 4 ? 'IGNORED' : 'NOT_PRESENT'};
  }
  function boundaryCandidates(frames, options = {}) {
    const check = validateFrames(frames); if (!check.ok) return check;
    const threshold = options.threshold;
    if (!validNumber(threshold) || threshold <= 0 || threshold > 1) return failure('INVALID_THRESHOLD', '候选阈值必须明确设为大于0且不超过1的值');
    const groups = new Map(), candidates = [], issues = [];
    frames.forEach((frame, index) => {
      const source = sourceHash(frame);
      if (!source || !verified(frame)) { issues.push({code: 'UNVERIFIED_FRAME_POSITION', frameId: frame.id, index}); return; }
      if (!groups.has(source)) groups.set(source, []); groups.get(source).push({frame, index});
    });
    for (const [source, group] of groups) {
      group.sort((a, b) => actualTime(a.frame) - actualTime(b.frame) || a.index - b.index);
      for (let index = 1; index < group.length; index++) {
        const previous = group[index - 1].frame, next = group[index].frame, startMs = actualTime(previous), endMs = actualTime(next);
        if (endMs <= startMs) { issues.push({code: 'DUPLICATE_DECODED_TIME', frameIds: [previous.id, next.id], timeMs: startMs}); continue; }
        const difference = frameDifference(previous.comparisonRaster, next.comparisonRaster);
        if (!difference.ok) { issues.push({code: difference.code, frameIds: [previous.id, next.id]}); continue; }
        if (difference.score >= threshold) candidates.push({status: 'BOUNDARY_CANDIDATE', kind: 'IMAGE_DIFFERENCE_ONLY', sourceHash: source, startMs, endMs,
          previousFrameId: previous.id, nextFrameId: next.id, difference: difference.score, threshold, metric: difference.metric,
          interpretation: 'POSSIBLE_VISUAL_OR_SHOT_CHANGE', confirmation: 'HUMAN_REVIEW_REQUIRED'});
      }
    }
    return {ok: true, candidates, issues, threshold, semanticInference: 'NONE', decodedFrameCount: [...groups.values()].reduce((sum, group) => sum + group.length, 0)};
  }
  return Object.freeze({VERSION, MAX_FRAMES, MAX_RASTER_PIXELS, planRefinement, mergeFrames, frameDifference, boundaryCandidates});
});
