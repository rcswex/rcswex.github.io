(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.TriAxisVisualEvents = api;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const VERSION = '2.0.0-visual-events.1';
  const ENUMS = Object.freeze({
    input_mode: ['IMAGE_SINGLE_STATE', 'IMAGE_SEQUENCE', 'VIDEO_FRAME_SAMPLING', 'VIDEO_NATIVE'],
    entity_type: ['PERSON', 'OBJECT'], identity_status: ['CONFIRMED', 'TENTATIVE', 'UNCERTAIN'],
    reference_frame: ['UNKNOWN', 'ANATOMICAL', 'IMAGE_FRAME', 'STAGE', 'OBJECT'],
    anatomical_side: ['UNKNOWN', 'LEFT', 'RIGHT', 'BILATERAL'], image_side: ['UNKNOWN', 'LEFT', 'RIGHT', 'CENTRE'],
    side_basis: ['UNRESOLVED', 'DIRECT_VISIBLE', 'SEQUENCE_INFERRED', 'USER_ADJUDICATED', 'SENSOR_MEASURED'],
    mirror_status: ['UNKNOWN', 'YES', 'NO'], occlusion: ['UNKNOWN', 'NONE', 'PARTIAL', 'FULL'],
    event_kind: ['STATIC_STATE', 'TEMPORAL_PROCESS', 'UNKNOWN'],
    boundary_status: ['MODEL_CANDIDATE', 'HUMAN_CONFIRMED', 'HUMAN_REJECTED'],
    evidence_level: ['VISIBLE_HIGH', 'VISIBLE_MEDIUM', 'USER_ADJUDICATED', 'RECONSTRUCTED_CANDIDATE', 'UNKNOWN']
  });
  const clone = value => JSON.parse(JSON.stringify(value));
  const own = (value, key) => value && Object.prototype.hasOwnProperty.call(value, key);
  const alias = (v, ...keys) => { for (const key of keys) if (own(v, key)) return v[key]; return undefined; };
  function fail(code, message, issues) { const error = new Error(message || code); error.code = code; if (issues) error.issues = issues; throw error; }
  function str(value, fallback = '') { if (value == null) return fallback; if (typeof value !== 'string') fail('INVALID_TEXT', '文本字段必须是文字'); if (value.length > 30000) fail('TEXT_LIMIT', '文本超出长度上限'); if (/(?:https?|file|blob|data|javascript):/i.test(value)) fail('URL_NOT_METADATA', '视觉事件元数据不保存URL、图片数据或外部路径'); return value; }
  const list = value => { if (value == null) return []; if (!Array.isArray(value)) fail('INVALID_LIST', '列表字段必须是数组'); return value.map(item => str(item)).filter(Boolean); };
  const unique = value => [...new Set(value)];
  const number = value => value == null ? null : value;
  const hash = value => typeof value === 'string' && /^(?:sha256:)?[a-f\d]{64}$/i.test(value) ? 'sha256:' + value.replace(/^sha256:/i, '').toLowerCase() : null;
  const finite = value => typeof value === 'number' && Number.isFinite(value);
  function checksum(value) { let n = 2166136261; for (let i = 0; i < value.length; i++) n = Math.imul(n ^ value.charCodeAt(i), 16777619); return (n >>> 0).toString(16).padStart(8, '0'); }
  function requestRecord(value) {
    const v = value || {}, rawHash = alias(v, 'image_hash', 'frame_sha256', 'frameSha256');
    if (rawHash != null && rawHash !== '' && !hash(rawHash)) fail('INVALID_DERIVED_HASH', '历史取帧记录的派生指纹无效');
    return {frame_id: str(alias(v, 'frame_id', 'id'), null), source_id: hash(alias(v, 'source_id', 'sourceId')) || str(alias(v, 'source_id', 'sourceId'), null),
      requested_timestamp_ms: number(alias(v, 'requested_timestamp_ms', 'requested_time_ms', 'requestedTimeMs')),
      decoded_timestamp_ms: number(alias(v, 'decoded_timestamp_ms', 'time_ms', 'timeMs')),
      timestamp_error_ms: number(alias(v, 'timestamp_error_ms', 'timestampErrorMs')),
      timestamp_kind: str(alias(v, 'timestamp_kind', 'timestampKind'), 'UNKNOWN'), image_hash: hash(rawHash),
      source_frame_number: number(alias(v, 'source_frame_number', 'sourceFrameNumber', 'original_frame_number', 'frameNumber')),
      width: number(v.width), height: number(v.height)};
  }
  function frameRecord(value, index) {
    const v = value || {};
    const rawImageHash = alias(v, 'image_hash', 'frame_sha256', 'frameSha256');
    if (rawImageHash != null && rawImageHash !== '' && !hash(rawImageHash)) fail('INVALID_DERIVED_HASH', '非空派生帧指纹无效，不能降级为未登记旧记录');
    return {frame_id: str(alias(v, 'frame_id', 'id')), source_id: hash(alias(v, 'source_id', 'sourceId')) || str(alias(v, 'source_id', 'sourceId'), null),
      filename: str(v.filename, null), source_size: number(alias(v, 'source_size', 'sourceSize')), source_mime: str(alias(v, 'source_mime', 'sourceMime'), null),
      requested_timestamp_ms: number(alias(v, 'requested_timestamp_ms', 'requested_time_ms', 'requestedTimeMs')),
      decoded_timestamp_ms: number(alias(v, 'decoded_timestamp_ms', 'time_ms', 'timeMs')),
      timestamp_error_ms: number(alias(v, 'timestamp_error_ms', 'timestampErrorMs')),
      timestamp_kind: str(alias(v, 'timestamp_kind', 'timestampKind'), 'UNKNOWN'),
      image_hash: hash(rawImageHash),
      width: number(v.width), height: number(v.height), scene_id: str(v.scene_id, null),
      sequence_index: v.sequence_index == null ? index : v.sequence_index,
      frame_ids: unique(list(alias(v, 'frame_ids', 'frameIds'))),
      requested_timestamps_ms: alias(v, 'requested_timestamps_ms', 'requestedTimesMs') == null ? [] : [...alias(v, 'requested_timestamps_ms', 'requestedTimesMs')],
      decoded_timestamps_ms: alias(v, 'decoded_timestamps_ms', 'decodedTimesMs') == null ? [] : [...alias(v, 'decoded_timestamps_ms', 'decodedTimesMs')],
      request_provenance: (alias(v, 'request_provenance', 'requestProvenance') || []).map(requestRecord)};
  }
  function observationRecord(value) {
    const v = value || {};
    return {observation_id: str(v.observation_id), frame_id: str(v.frame_id), reference_frame: str(v.reference_frame, 'UNKNOWN'),
      body_selector: str(v.body_selector, null), image_selector: str(v.image_selector, null), object_target: str(v.object_target, null),
      anatomical_side: str(v.anatomical_side, 'UNKNOWN'), image_side: str(v.image_side, 'UNKNOWN'), side_basis: str(v.side_basis, 'UNRESOLVED'),
      side_evidence_frames: unique(list(v.side_evidence_frames)), mirror_status: str(v.mirror_status, 'UNKNOWN'),
      camera_rotation_degrees: number(v.camera_rotation_degrees), frame_flipped: str(v.frame_flipped, 'UNKNOWN'),
      visible: v.visible == null ? null : v.visible, occlusion: str(v.occlusion, 'UNKNOWN'),
      relation_candidate: str(v.relation_candidate, null), confidence: number(v.confidence), unknowns: list(v.unknowns), review_reason: str(v.review_reason)};
  }
  function trackRecord(value) {
    const v = value || {};
    return {track_id: str(v.track_id), label: str(v.label), entity_type: str(v.entity_type, 'PERSON'), identity_status: str(v.identity_status, 'UNCERTAIN'),
      identity_evidence_frames: unique(list(v.identity_evidence_frames)), review_reason: str(v.review_reason), unknowns: list(v.unknowns),
      observations: (v.observations || []).map(observationRecord)};
  }
  function eventRecord(value) {
    const v = value || {};
    return {event_id: str(v.event_id), event_kind: str(v.event_kind, 'UNKNOWN'), start_ms: number(v.start_ms), end_ms: number(v.end_ms),
      evidence_frames: unique(list(v.evidence_frames)), track_ids: unique(list(v.track_ids)),
      boundary_status: str(v.boundary_status, 'MODEL_CANDIDATE'), evidence_level: str(v.evidence_level, 'UNKNOWN'),
      open_action_score: str(v.open_action_score), formal_score_candidate: str(v.formal_score_candidate, null), unknowns: list(v.unknowns),
      review_reason: str(v.review_reason), lifecycle: str(v.lifecycle, 'ACTIVE'), derived_from: unique(list(v.derived_from)), superseded_by: unique(list(v.superseded_by))};
  }
  function metadataOnly(value) {
    const v = value || {}, p = v.provenance || {}, d = v.domain_profile || {}, s = v.sampling || {}, o = v.outputs || {};
    if (v.media_hash != null && v.media_hash !== '' && !hash(v.media_hash)) fail('INVALID_MEDIA_HASH', '非空原媒体指纹无效');
    return {schema: 'VISUAL_EVENT_TIMELINE', schema_version: VERSION, timeline_id: str(v.timeline_id), revision: v.revision ?? 0,
      media_id: str(v.media_id), media_hash: hash(v.media_hash), input_mode: str(v.input_mode),
      domain_profile: {domain_name: str(d.domain_name), medium: str(d.medium, null), apparatus_or_objects: list(d.apparatus_or_objects), rule_and_safety_constraints: list(d.rule_and_safety_constraints)},
      sampling: {requested_interval_ms: number(s.requested_interval_ms), adaptive_refinement: s.adaptive_refinement === true, minimum_interval_ms: number(s.minimum_interval_ms), decoder_version: str(s.decoder_version, 'UNKNOWN')},
      sources: (v.sources || []).map(source => ({source_id: str(source.source_id, null), filename: str(source.filename, null), source_size: number(source.source_size), source_mime: str(source.source_mime, null)})),
      frames: (v.frames || []).map(frameRecord), tracks: (v.tracks || []).map(trackRecord), events: (v.events || []).map(eventRecord),
      outputs: {score_candidate: str(o.score_candidate), feeling_prose_candidate: str(o.feeling_prose_candidate), realization_prose_candidate: str(o.realization_prose_candidate), sentence_event_refs: (o.sentence_event_refs || []).map(item => ({sentence_id: str(item.sentence_id), event_ids: unique(list(item.event_ids))}))},
      provenance: {visual_model: str(p.visual_model, null), llm_model: str(p.llm_model, null), prompt_version: str(p.prompt_version, null), a04_version: str(p.a04_version, null), a03_version: str(p.a03_version, null), source_lexicon_version: str(p.source_lexicon_version, null), human_review: str(p.human_review, 'PENDING'), recognition_status: str(p.recognition_status, 'MANUAL_DRAFT_NO_AUTOMATIC_RECOGNITION')},
      history: (v.history || []).map(item => ({revision: item.revision, operation: str(item.operation), event_ids: list(item.event_ids), track_ids: list(item.track_ids), reason: str(item.reason)}))};
  }
  function validateTimeline(value) {
    const errors = [], warnings = []; let t;
    try { t = metadataOnly(value); } catch (error) { return {ok: false, errors: [{code: error.code || 'INVALID_METADATA', message: error.message}], warnings}; }
    const err = (code, message, id) => errors.push({code, message, id: id || null});
    const enumeration = (record, key, id) => { if (!ENUMS[key].includes(record[key])) err('INVALID_ENUM', key + '取值未登记', id); };
    if (value?.schema_version && value.schema_version !== VERSION) err('UNSUPPORTED_SCHEMA_VERSION', '未知事件格式版本，不静默迁移');
    if (!t.timeline_id || !Number.isInteger(t.revision) || t.revision < 0) err('INVALID_TIMELINE_ID_REVISION', '事件稿需稳定标识和非负修订号');
    enumeration(t, 'input_mode');
    if (!t.frames.length) err('NO_FRAMES', '事件稿需要提供真实来源帧');
    if (t.input_mode === 'IMAGE_SINGLE_STATE' && t.frames.length !== 1) err('SINGLE_IMAGE_CARDINALITY', '单图模式只接受一幅图');
    if (t.input_mode === 'IMAGE_SEQUENCE' && t.frames.length < 2) err('IMAGE_SEQUENCE_CARDINALITY', '有序图组至少需要两幅图');
    const frameMap = new Map(), trackMap = new Map(), eventMap = new Map(), observationIds = new Set();
    t.frames.forEach(frame => {
      if (!frame.frame_id || frameMap.has(frame.frame_id)) err('DUPLICATE_OR_MISSING_FRAME_ID', '帧标识缺失或重复', frame.frame_id);
      frameMap.set(frame.frame_id, frame);
      if (!Number.isInteger(frame.sequence_index) || frame.sequence_index < 0) err('INVALID_FRAME_SEQUENCE', '帧序位须为非负整数', frame.frame_id);
      for (const field of ['requested_timestamp_ms', 'decoded_timestamp_ms', 'source_size']) if (frame[field] !== null && (!finite(frame[field]) || frame[field] < 0)) err('INVALID_FRAME_NUMBER', field + '须非负有限数', frame.frame_id);
      if (frame.timestamp_error_ms !== null && !finite(frame.timestamp_error_ms)) err('INVALID_FRAME_NUMBER', '时间误差须为有符号有限数', frame.frame_id);
      for (const field of ['width', 'height']) if (frame[field] !== null && (!Number.isInteger(frame[field]) || frame[field] <= 0)) err('INVALID_FRAME_SIZE', '帧尺寸须为正整数', frame.frame_id);
      if (frame.timestamp_kind === 'STILL_IMAGE' && (frame.decoded_timestamp_ms !== null || frame.requested_timestamp_ms !== null)) err('STILL_IMAGE_TIME', '静态图像不能登记虚构秒数', frame.frame_id);
      if (frame.timestamp_kind !== 'DECODED_PRESENTATION_TIME' && frame.decoded_timestamp_ms !== null) err('UNVERIFIED_FRAME_TIME', '非实际解码时间不能用作观测时间', frame.frame_id);
      if (frame.timestamp_kind === 'DECODED_PRESENTATION_TIME' && frame.decoded_timestamp_ms === null) warnings.push({code: 'UNKNOWN_DECODED_TIME', id: frame.frame_id});
      if (!hash(frame.source_id)) warnings.push({code: 'UNVERIFIABLE_MEDIA_ID', id: frame.frame_id});
      if (!frame.image_hash) warnings.push({code: 'DERIVED_FRAME_HASH_NOT_REGISTERED', id: frame.frame_id});
      for (const field of ['requested_timestamps_ms', 'decoded_timestamps_ms']) if (frame[field].some(time => !finite(time) || time < 0)) err('INVALID_FRAME_HISTORY_TIME', '历史取帧时间须为非负有限数', frame.frame_id);
      frame.request_provenance.forEach(record => {
        if (record.source_id && record.source_id !== frame.source_id) err('CONFLICTING_REQUEST_SOURCE', '历史取帧记录不属于同一原媒体', frame.frame_id);
        for (const field of ['requested_timestamp_ms', 'decoded_timestamp_ms', 'source_frame_number']) if (record[field] !== null && (!finite(record[field]) || record[field] < 0)) err('INVALID_REQUEST_HISTORY_NUMBER', '历史取帧数字无效', frame.frame_id);
        if (record.timestamp_error_ms !== null && !finite(record.timestamp_error_ms)) err('INVALID_REQUEST_HISTORY_NUMBER', '历史时间误差无效', frame.frame_id);
        if (record.decoded_timestamp_ms !== null && record.timestamp_kind !== 'DECODED_PRESENTATION_TIME') err('UNVERIFIED_REQUEST_HISTORY_TIME', '历史请求时间不能冒充实际帧时间', frame.frame_id);
        if (record.timestamp_kind === 'STILL_IMAGE' && record.requested_timestamp_ms !== null) err('STILL_IMAGE_TIME', '静态图像历史不补造时间', frame.frame_id);
      });
    });
    const video = t.input_mode.startsWith('VIDEO');
    const videoSources = unique(t.frames.map(frame => frame.source_id));
    if (video && videoSources.length !== 1) err('INCOMPATIBLE_MEDIA', '一个视频事件稿不能混合不同原视频的时间轴');
    if (!video && t.frames.some(frame => frame.timestamp_kind !== 'STILL_IMAGE')) err('INCOMPATIBLE_INPUT_MODE', '单图／图组模式需要静态图像帧');
    if (video && t.frames.some(frame => frame.timestamp_kind === 'STILL_IMAGE')) err('INCOMPATIBLE_INPUT_MODE', '视频时间轴不能混入独立静态图像');
    for (const key of ['requested_interval_ms', 'minimum_interval_ms']) if (t.sampling[key] !== null && (!finite(t.sampling[key]) || t.sampling[key] <= 0)) err('INVALID_SAMPLING_INTERVAL', '取帧间隔须为正数');
    const refsExist = (ids, owner) => ids.forEach(id => { if (!frameMap.has(id)) err('UNKNOWN_EVIDENCE_FRAME', '证据引用未提供的帧', owner); });
    t.tracks.forEach(track => {
      if (!track.track_id || trackMap.has(track.track_id)) err('DUPLICATE_OR_MISSING_TRACK_ID', '人物／对象轨标识缺失或重复', track.track_id);
      trackMap.set(track.track_id, track); enumeration(track, 'entity_type', track.track_id); enumeration(track, 'identity_status', track.track_id); refsExist(track.identity_evidence_frames, track.track_id);
      if (track.identity_status === 'CONFIRMED' && (!track.review_reason.trim() || !track.identity_evidence_frames.length)) err('UNSUPPORTED_IDENTITY_CONFIRMATION', '确认人物身份需要证据帧和人工理由', track.track_id);
    });
    t.tracks.forEach(track => track.observations.forEach(observation => {
      const id = observation.observation_id;
      if (!id || observationIds.has(id)) err('DUPLICATE_OR_MISSING_OBSERVATION_ID', '观察记录标识缺失或重复', id); observationIds.add(id);
      refsExist([observation.frame_id, ...observation.side_evidence_frames], id);
      for (const key of ['reference_frame', 'anatomical_side', 'image_side', 'side_basis', 'mirror_status', 'occlusion']) enumeration(observation, key, id);
      if (!['UNKNOWN', 'YES', 'NO'].includes(observation.frame_flipped)) err('INVALID_ENUM', '画面翻转状态未登记', id);
      if (observation.visible !== null && typeof observation.visible !== 'boolean') err('INVALID_VISIBILITY', '可见性应为是／否／未知', id);
      if (observation.occlusion === 'FULL' && observation.visible === true) err('CONTRADICTORY_VISIBILITY', '完全遮挡不能同时登记为可见', id);
      if (observation.confidence !== null && (!finite(observation.confidence) || observation.confidence < 0 || observation.confidence > 1)) err('INVALID_CONFIDENCE', '置信度须为0至1或未知', id);
      if (observation.camera_rotation_degrees !== null && !finite(observation.camera_rotation_degrees)) err('INVALID_CAMERA_ROTATION', '镜头旋转角须为有限数或未知', id);
      if (observation.object_target && trackMap.get(observation.object_target)?.entity_type !== 'OBJECT') err('UNKNOWN_OBJECT_TRACK', '关系目标必须是已登记对象轨', id);
      if (observation.reference_frame === 'OBJECT' && !observation.object_target) err('MISSING_OBJECT_REFERENCE', '对象参照系需要指明对象轨', id);
      if (observation.anatomical_side !== 'UNKNOWN' && observation.side_basis === 'UNRESOLVED') err('UNSUPPORTED_ANATOMICAL_SIDE', '未解决侧别不能自动写成解剖左右', id);
      if (observation.side_basis === 'USER_ADJUDICATED' && !observation.review_reason.trim()) err('MISSING_SIDE_REASON', '人工侧别裁定需要理由', id);
      if (observation.side_basis === 'SEQUENCE_INFERRED' && observation.side_evidence_frames.length < 2) err('MISSING_SEQUENCE_EVIDENCE', '由序列推知侧别需要至少两幅证据帧', id);
      if (t.input_mode === 'IMAGE_SINGLE_STATE' && observation.anatomical_side !== 'UNKNOWN' && !['USER_ADJUDICATED', 'SENSOR_MEASURED'].includes(observation.side_basis)) err('SINGLE_IMAGE_ANATOMICAL_SIDE', '单张图像不能独立证明解剖侧别，应保留未知或登记外部人工依据', id);
      if (observation.body_selector?.startsWith('左') && observation.anatomical_side !== 'LEFT' || observation.body_selector?.startsWith('右') && observation.anatomical_side !== 'RIGHT') err('SIDE_SELECTOR_CONFLICT', '身体选择器与明确登记的解剖侧别不一致', id);
    }));
    t.events.forEach(event => { if (!event.event_id || eventMap.has(event.event_id)) err('DUPLICATE_OR_MISSING_EVENT_ID', '事件标识缺失或重复', event.event_id); eventMap.set(event.event_id, event); });
    const availableTimes = t.frames.map(frame => frame.decoded_timestamp_ms).filter(finite);
    t.events.forEach(event => {
      const id = event.event_id; for (const key of ['event_kind', 'boundary_status', 'evidence_level']) enumeration(event, key, id);
      if (!['ACTIVE', 'SUPERSEDED'].includes(event.lifecycle)) err('INVALID_LIFECYCLE', '事件生命周期未登记', id);
      refsExist(event.evidence_frames, id);
      event.track_ids.forEach(trackId => { if (!trackMap.has(trackId)) err('UNKNOWN_EVENT_TRACK', '事件引用未登记人物／对象轨', id); });
      [...event.derived_from, ...event.superseded_by].forEach(parent => { if (!eventMap.has(parent) || parent === id) err('INVALID_HISTORY_LINK', '事件历史引用无效', id); });
      if (event.lifecycle === 'SUPERSEDED' && !event.superseded_by.length) err('MISSING_REPLACEMENT_LINK', '已被替代事件必须保留新事件链接', id);
      if ((event.start_ms === null) !== (event.end_ms === null)) err('PARTIAL_EVENT_TIME', '事件起止需同时明确或同时未知', id);
      if (event.start_ms !== null && (!finite(event.start_ms) || !finite(event.end_ms) || event.start_ms < 0 || event.end_ms < event.start_ms)) err('INVALID_EVENT_TIME', '事件时间范围无效', id);
      if (!video && (event.start_ms !== null || event.end_ms !== null)) err('IMAGE_EVENT_SECONDS', '单图及图组不能凭序位补造秒数', id);
      if (video && event.start_ms !== null && (!availableTimes.length || event.start_ms < Math.min(...availableTimes) || event.end_ms > Math.max(...availableTimes))) err('TIME_OUTSIDE_EVIDENCE', '事件边界超出已提供实际帧的时间窗', id);
      if (!event.evidence_frames.length && event.evidence_level !== 'RECONSTRUCTED_CANDIDATE') err('MISSING_EVENT_EVIDENCE', '事件必须引用真实帧，或明确标为重建候选', id);
      if (t.input_mode === 'IMAGE_SINGLE_STATE' && event.event_kind === 'TEMPORAL_PROCESS' && event.evidence_level !== 'RECONSTRUCTED_CANDIDATE') err('SINGLE_IMAGE_PROCESS', '单图不能证明过程，只可登记重建候选', id);
      if (event.boundary_status === 'HUMAN_REJECTED' && !event.review_reason.trim()) err('MISSING_REJECTION_REASON', '拒绝事件需要保留人工理由', id);
      if (event.boundary_status === 'HUMAN_CONFIRMED') {
        const evidence = event.evidence_frames.map(frameId => frameMap.get(frameId)).filter(Boolean);
        if (!event.review_reason.trim() || !evidence.length || ['UNKNOWN', 'RECONSTRUCTED_CANDIDATE'].includes(event.evidence_level) || evidence.some(frame => !hash(frame.source_id))) err('UNSUPPORTED_CONFIRMATION', '未证事件不能确认为人工确认；需有效来源、证据等级和裁定理由', id);
        if (event.event_kind === 'UNKNOWN' || t.input_mode === 'IMAGE_SINGLE_STATE' && event.event_kind !== 'STATIC_STATE') err('UNSUPPORTED_CONFIRMED_KIND', '事件类型未确定或单图过程不能确认', id);
        if ((event.event_kind === 'TEMPORAL_PROCESS' || event.end_ms > event.start_ms) && evidence.length < 2) err('INSUFFICIENT_TEMPORAL_EVIDENCE', '时间过程需要多帧证据', id);
        if (video && event.event_kind === 'TEMPORAL_PROCESS' && (evidence.some(frame => frame.decoded_timestamp_ms === null) || unique(evidence.map(frame => frame.decoded_timestamp_ms)).length < 2)) err('UNVERIFIED_TEMPORAL_EVIDENCE', '视频过程需不同实际解码时刻的证据', id);
      }
    });
    t.outputs.sentence_event_refs.forEach(item => { if (!item.sentence_id || !item.event_ids.length || item.event_ids.some(id => !eventMap.has(id))) err('INVALID_OUTPUT_EVENT_LINK', '输出句必须能回指来源事件'); });
    if (!['PENDING', 'COMPLETE'].includes(t.provenance.human_review)) err('INVALID_REVIEW_STATUS', '人工复核状态无效');
    const pending = t.events.some(event => event.lifecycle === 'ACTIVE' && event.boundary_status === 'MODEL_CANDIDATE');
    if (t.provenance.human_review === 'COMPLETE' && (pending || !t.events.length)) err('PREMATURE_COMPLETE_REVIEW', '未确认事件不能标整稿复核完成');
    return {ok: !errors.length, errors, warnings};
  }
  function checked(t) { const result = validateTimeline(t); if (!result.ok) fail(result.errors[0].code, result.errors[0].message, result.errors); return t; }
  function createTimeline(frames, inputMode, options = {}) {
    if (!Array.isArray(frames)) fail('INVALID_FRAMES', '来源帧应为数组');
    const records = frames.map(frameRecord), fingerprint = checksum(JSON.stringify(records.map(frame => [frame.frame_id, frame.source_id, frame.image_hash, frame.decoded_timestamp_ms])));
    const timelineId = str(options.timeline_id, 'visual-' + fingerprint), sourceIds = unique(records.map(frame => frame.source_id));
    const t = metadataOnly({timeline_id: timelineId, revision: 0, input_mode: inputMode, media_id: sourceIds.length === 1 ? sourceIds[0] || timelineId : timelineId, media_hash: sourceIds.length === 1 ? hash(sourceIds[0]) : null,
      sources: unique(records.map(frame => JSON.stringify({source_id: frame.source_id, filename: frame.filename, source_size: frame.source_size, source_mime: frame.source_mime}))).map(item => JSON.parse(item)),
      domain_profile: options.domain_profile, sampling: options.sampling, frames: records, tracks: [], events: [], history: [], provenance: {human_review: 'PENDING', recognition_status: 'MANUAL_DRAFT_NO_AUTOMATIC_RECOGNITION'}});
    return checked(t);
  }
  function nextId(t, prefix) { const ids = new Set([...t.events.map(e => e.event_id), ...t.tracks.map(track => track.track_id), ...t.tracks.flatMap(track => track.observations.map(o => o.observation_id))]); let i = 1; while (ids.has(prefix + i)) i++; return prefix + i; }
  function transaction(timeline, operation, edit, details = {}) {
    checked(timeline); const t = metadataOnly(timeline); edit(t); t.revision++;
    t.provenance.human_review = t.events.some(e => e.lifecycle === 'ACTIVE') && t.events.filter(e => e.lifecycle === 'ACTIVE').every(e => e.boundary_status !== 'MODEL_CANDIDATE') ? 'COMPLETE' : 'PENDING';
    t.history.push({revision: t.revision, operation, event_ids: details.event_ids || [], track_ids: details.track_ids || [], reason: str(details.reason)});
    return checked(t);
  }
  function activeEvent(t, id) { const event = t.events.find(item => item.event_id === id); if (!event || event.lifecycle !== 'ACTIVE') fail('EVENT_NOT_ACTIVE', '事件不存在或已经被新事件替代'); return event; }
  function trackById(t, id) { const track = t.tracks.find(item => item.track_id === id); if (!track) fail('UNKNOWN_TRACK', '人物／对象轨不存在'); return track; }
  function reasonOf(value) { const reason = str(typeof value === 'string' ? value : value?.reason).trim(); if (!reason) fail('MISSING_REVIEW_REASON', '请填写人工修订或确认理由'); return reason; }
  function invalidateEvents(t, trackId) { t.events.forEach(event => { if (event.lifecycle === 'ACTIVE' && event.track_ids.includes(trackId) && event.boundary_status === 'HUMAN_CONFIRMED') { event.boundary_status = 'MODEL_CANDIDATE'; event.review_reason = ''; } }); }
  function addTrack(t, data = {}) { return transaction(t, 'ADD_TRACK', draft => { if (data.track_id && draft.tracks.some(track => track.track_id === data.track_id)) fail('DUPLICATE_TRACK_ID', '轨标识重复'); draft.tracks.push(trackRecord({...data, track_id: data.track_id || nextId(draft, 'track-'), observations: []})); }); }
  function updateTrack(t, id, patch = {}) { return transaction(t, 'UPDATE_TRACK', draft => { const track = trackById(draft, id); if (patch.track_id && patch.track_id !== id) fail('IMMUTABLE_ID', '稳定轨标识不可修改'); const updated = trackRecord({...track, ...patch, track_id: id, observations: track.observations}); draft.tracks[draft.tracks.indexOf(track)] = updated; invalidateEvents(draft, id); }, {track_ids: [id]}); }
  function addObservation(t, trackId, data = {}) { return transaction(t, 'ADD_OBSERVATION', draft => { const track = trackById(draft, trackId); track.observations.push(observationRecord({...data, observation_id: data.observation_id || nextId(draft, 'observation-')})); invalidateEvents(draft, trackId); }, {track_ids: [trackId]}); }
  function updateObservation(t, trackId, id, patch = {}) { return transaction(t, 'UPDATE_OBSERVATION', draft => { const track = trackById(draft, trackId), index = track.observations.findIndex(item => item.observation_id === id); if (index < 0) fail('UNKNOWN_OBSERVATION', '观察记录不存在'); if (patch.observation_id && patch.observation_id !== id) fail('IMMUTABLE_ID', '观察标识不可修改'); track.observations[index] = observationRecord({...track.observations[index], ...patch, observation_id: id}); invalidateEvents(draft, trackId); }, {track_ids: [trackId]}); }
  function addEvent(t, data = {}) { return transaction(t, 'ADD_EVENT', draft => { if (data.boundary_status && data.boundary_status !== 'MODEL_CANDIDATE') fail('EXPLICIT_REVIEW_REQUIRED', '新事件必须先登记为未确认，再明确确认或拒绝'); draft.events.push(eventRecord({...data, event_id: data.event_id || nextId(draft, 'event-'), event_kind: data.event_kind || (draft.input_mode === 'IMAGE_SINGLE_STATE' ? 'STATIC_STATE' : 'UNKNOWN'), boundary_status: 'MODEL_CANDIDATE', lifecycle: 'ACTIVE', derived_from: [], superseded_by: []})); }); }
  function updateEvent(t, id, patch = {}) { return transaction(t, 'UPDATE_EVENT', draft => { const event = activeEvent(draft, id); for (const key of ['event_id', 'derived_from', 'superseded_by', 'lifecycle', 'boundary_status']) if (own(patch, key)) fail('IMMUTABLE_EVENT_STATE', '事件标识和复核状态须通过专用操作修改'); draft.events[draft.events.indexOf(event)] = eventRecord({...event, ...patch, boundary_status: 'MODEL_CANDIDATE', review_reason: ''}); }, {event_ids: [id]}); }
  function confirmEvent(t, id, review) { const reason = reasonOf(review); return transaction(t, 'CONFIRM_EVENT', draft => { const event = activeEvent(draft, id); event.boundary_status = 'HUMAN_CONFIRMED'; event.review_reason = reason; }, {event_ids: [id], reason}); }
  function rejectEvent(t, id, review) { const reason = reasonOf(review); return transaction(t, 'REJECT_EVENT', draft => { const event = activeEvent(draft, id); event.boundary_status = 'HUMAN_REJECTED'; event.review_reason = reason; }, {event_ids: [id], reason}); }
  function splitEvent(t, id, options = {}) {
    const reason = reasonOf(options);
    return transaction(t, 'SPLIT_EVENT', draft => {
      const original = activeEvent(draft, id), frameMap = new Map(draft.frames.map(frame => [frame.frame_id, frame]));
      if (original.boundary_status === 'HUMAN_REJECTED') fail('REJECTED_EVENT', '先修改被拒绝事件，再拆分');
      if (original.evidence_frames.length < 2 || draft.input_mode === 'IMAGE_SINGLE_STATE') fail('INSUFFICIENT_SPLIT_EVIDENCE', '拆分时间关系至少需要两幅证据帧，单图不能拆出过程');
      let left = options.left_frames && unique(list(options.left_frames)), right = options.right_frames && unique(list(options.right_frames));
      const at = options.at_ms;
      if (at != null) {
        if (!draft.input_mode.startsWith('VIDEO') || !finite(at) || original.start_ms === null || !(original.start_ms < at && at < original.end_ms)) fail('INVALID_SPLIT_TIME', '拆分位置须处于已登记视频事件区间内部');
        if (original.evidence_frames.some(frameId => !finite(frameMap.get(frameId).decoded_timestamp_ms))) fail('UNKNOWN_SPLIT_TIME', '实际帧时间未知时不能按秒拆分');
        left ||= original.evidence_frames.filter(frameId => frameMap.get(frameId).decoded_timestamp_ms <= at);
        right ||= original.evidence_frames.filter(frameId => frameMap.get(frameId).decoded_timestamp_ms >= at);
      }
      if (!left?.length || !right?.length || unique([...left, ...right]).length !== original.evidence_frames.length || [...left, ...right].some(frameId => !original.evidence_frames.includes(frameId))) fail('INVALID_SPLIT_PARTITION', '左右证据须非空，完整保留原事件帧且不能添加未提供证据');
      const order = frameId => draft.input_mode.startsWith('VIDEO') ? frameMap.get(frameId).decoded_timestamp_ms : frameMap.get(frameId).sequence_index;
      if ([...left, ...right].some(frameId => !finite(order(frameId))) || Math.max(...left.map(order)) > Math.min(...right.map(order))) fail('CONFLICTING_SPLIT_ORDER', '拆分证据次序交叉或未知');
      if (at != null && (left.some(frameId => order(frameId) > at) || right.some(frameId => order(frameId) < at))) fail('CONFLICTING_SPLIT_TIME', '拆分证据与指定边界所在侧不一致');
      if (original.start_ms !== null && at == null) fail('MISSING_SPLIT_TIME', '已定时事件需要明确拆分时间');
      const leftId = nextId(draft, 'event-');
      const child = evidence => eventRecord({...original, evidence_frames: evidence, formal_score_candidate: null, boundary_status: 'MODEL_CANDIDATE', review_reason: '', derived_from: [id], superseded_by: [], unknowns: unique([...original.unknowns, '人工拆分边界待复核：' + reason])});
      const a = child(left); a.event_id = leftId; a.end_ms = at ?? null; a.start_ms = at == null ? null : original.start_ms; draft.events.push(a);
      const b = child(right); b.event_id = nextId(draft, 'event-'); b.start_ms = at ?? null; b.end_ms = at == null ? null : original.end_ms; draft.events.push(b);
      original.lifecycle = 'SUPERSEDED'; original.superseded_by = [a.event_id, b.event_id];
    }, {event_ids: [id], reason});
  }
  function mergeEvents(t, ids, options = {}) {
    const reason = reasonOf(options), selectedIds = unique(list(ids));
    if (selectedIds.length < 2) fail('MERGE_SELECTION', '请选择至少两个不同事件');
    return transaction(t, 'MERGE_EVENTS', draft => {
      const selected = selectedIds.map(id => activeEvent(draft, id)), frameMap = new Map(draft.frames.map(frame => [frame.frame_id, frame]));
      if (selected.some(event => event.boundary_status === 'HUMAN_REJECTED')) fail('REJECTED_EVENT', '被拒绝事件不能直接并入');
      const evidence = unique(selected.flatMap(event => event.evidence_frames)), sourceIds = unique(evidence.map(id => frameMap.get(id).source_id));
      if (draft.input_mode.startsWith('VIDEO') && sourceIds.length !== 1) fail('INCOMPATIBLE_MEDIA', '不能合并不同原视频的时间轴');
      const scenes = unique(evidence.map(id => frameMap.get(id).scene_id).filter(Boolean));
      if (scenes.length > 1) fail('INCOMPATIBLE_SCENES', '不同镜头不能静默合成一个动作事件');
      const timed = selected.filter(event => event.start_ms !== null);
      if (timed.length && timed.length !== selected.length) fail('INCOMPATIBLE_TIMING', '已知时间与未知时间事件不能直接合并');
      let gap = false;
      if (timed.length) { const ordered = [...timed].sort((a, b) => a.start_ms - b.start_ms); let end = ordered[0].end_ms; for (const event of ordered.slice(1)) { if (event.start_ms > end) gap = true; end = Math.max(end, event.end_ms); } if (gap && options.allow_gap !== true) fail('UNOBSERVED_GAP', '事件间有未登记区间，须明确允许并保留未知说明'); }
      const merged = eventRecord({event_id: nextId(draft, 'event-'), event_kind: selected.every(event => event.event_kind === selected[0].event_kind) ? selected[0].event_kind : 'UNKNOWN',
        start_ms: timed.length ? Math.min(...timed.map(event => event.start_ms)) : null, end_ms: timed.length ? Math.max(...timed.map(event => event.end_ms)) : null,
        evidence_frames: evidence.sort((a, b) => frameMap.get(a).sequence_index - frameMap.get(b).sequence_index), track_ids: unique(selected.flatMap(event => event.track_ids)),
        evidence_level: evidence.length ? 'UNKNOWN' : 'RECONSTRUCTED_CANDIDATE', open_action_score: options.open_action_score ?? selected.map(event => event.open_action_score).filter(Boolean).join('；'), formal_score_candidate: null,
        unknowns: unique([...selected.flatMap(event => event.unknowns), '人工合并后须重新复核：' + reason, ...(gap ? ['合并包含未经观察的间隔，不能当作连续动作证据'] : [])]), derived_from: selectedIds});
      draft.events.push(merged); selected.forEach(event => { event.lifecycle = 'SUPERSEDED'; event.superseded_by = [merged.event_id]; });
    }, {event_ids: selectedIds, reason});
  }
  function buildIndex(timeline, options = {}) {
    checked(timeline); const frameToEvents = Object.create(null), eventToFrames = Object.create(null), trackToEvents = Object.create(null);
    timeline.frames.forEach(frame => { frameToEvents[frame.frame_id] = []; }); timeline.tracks.forEach(track => { trackToEvents[track.track_id] = []; });
    timeline.events.filter(event => options.includeHistory || event.lifecycle === 'ACTIVE').filter(event => options.includeRejected !== false || event.boundary_status !== 'HUMAN_REJECTED').forEach(event => {
      eventToFrames[event.event_id] = [...event.evidence_frames]; event.evidence_frames.forEach(id => frameToEvents[id].push(event.event_id)); event.track_ids.forEach(id => trackToEvents[id].push(event.event_id));
    });
    return {frameToEvents, eventToFrames, trackToEvents};
  }
  function serialize(timeline) { checked(timeline); return JSON.stringify(metadataOnly(timeline), null, 2); }
  return Object.freeze({VERSION, ENUMS, createTimeline, validateTimeline, metadataOnly, serialize, addTrack, updateTrack, addObservation, updateObservation, addEvent, updateEvent, confirmEvent, rejectEvent, splitEvent, mergeEvents, buildIndex});
});
