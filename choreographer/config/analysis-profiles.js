/* Analysis assumptions only. Never mutates the published lexicon or coordinates. */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.TriAxisProfiles = api;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const VERSION = '1.0.0';
  const DEFAULT_PROFILE_ID = 'UNIT_STEP_EQUAL21_TEXTURE_V1';
  const clone = value => JSON.parse(JSON.stringify(value));
  function freeze(value) {
    if (value && typeof value === 'object') {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  }
  // These are disjoint analytical channels, not measured anatomical mass shares.
  // The UI treats head posture and face as sibling selectors; gaze belongs to face.
  const atoms = [
    ['HEAD', '头姿', 'BODY_CHANNEL'], ['FACE', '面部（除目光通道）', 'BODY_CHANNEL'],
    ['GAZE', '目光', 'GAZE_CHANNEL'], ['NECK', '颈', 'BODY_CHANNEL'],
    ['SHOULDER_GIRDLE', '肩带', 'BODY_CHANNEL'], ['CHEST', '胸', 'BODY_CHANNEL'],
    ['UPPER_BACK', '上背', 'BODY_CHANNEL'], ['WAIST', '腰', 'BODY_CHANNEL'],
    ['PELVIS', '骨盆', 'BODY_CHANNEL'],
    ['LEFT_UPPER_ARM', '左上臂', 'BODY_CHANNEL'], ['RIGHT_UPPER_ARM', '右上臂', 'BODY_CHANNEL'],
    ['LEFT_FOREARM', '左前臂', 'BODY_CHANNEL'], ['RIGHT_FOREARM', '右前臂', 'BODY_CHANNEL'],
    ['LEFT_HAND', '左手', 'BODY_CHANNEL'], ['RIGHT_HAND', '右手', 'BODY_CHANNEL'],
    ['LEFT_THIGH', '左大腿', 'BODY_CHANNEL'], ['RIGHT_THIGH', '右大腿', 'BODY_CHANNEL'],
    ['LEFT_SHIN', '左小腿', 'BODY_CHANNEL'], ['RIGHT_SHIN', '右小腿', 'BODY_CHANNEL'],
    ['LEFT_FOOT', '左脚', 'BODY_CHANNEL'], ['RIGHT_FOOT', '右脚', 'BODY_CHANNEL']
  ].map(([id, label, kind]) => ({id, label, kind}));
  const allAtoms = atoms.map(atom => atom.id);
  const torso = ['SHOULDER_GIRDLE', 'CHEST', 'UPPER_BACK', 'WAIST', 'PELVIS'];
  const leftArm = ['LEFT_UPPER_ARM', 'LEFT_FOREARM', 'LEFT_HAND'];
  const rightArm = ['RIGHT_UPPER_ARM', 'RIGHT_FOREARM', 'RIGHT_HAND'];
  const leftLeg = ['LEFT_THIGH', 'LEFT_SHIN', 'LEFT_FOOT'];
  const rightLeg = ['RIGHT_THIGH', 'RIGHT_SHIN', 'RIGHT_FOOT'];
  const selectors = {
    '全身': allAtoms, '上半身': [...torso, ...leftArm, ...rightArm],
    '下半身': [...leftLeg, ...rightLeg], '头': ['HEAD'], '面部': ['FACE', 'GAZE'],
    '颈': ['NECK'], '肩带': ['SHOULDER_GIRDLE'], '胸': ['CHEST'],
    '上背': ['UPPER_BACK'], '腰': ['WAIST'], '骨盆': ['PELVIS'],
    '上臂': ['LEFT_UPPER_ARM', 'RIGHT_UPPER_ARM'], '前臂': ['LEFT_FOREARM', 'RIGHT_FOREARM'],
    '手': ['LEFT_HAND', 'RIGHT_HAND'], '大腿': ['LEFT_THIGH', 'RIGHT_THIGH'],
    '小腿': ['LEFT_SHIN', 'RIGHT_SHIN'], '脚': ['LEFT_FOOT', 'RIGHT_FOOT'],
    '躯干': torso, '臂': [...leftArm, ...rightArm], '腿': [...leftLeg, ...rightLeg],
    '目光': ['GAZE'],
    '左手': ['LEFT_HAND'], '右手': ['RIGHT_HAND'],
    '左上臂': ['LEFT_UPPER_ARM'], '右上臂': ['RIGHT_UPPER_ARM'],
    '左前臂': ['LEFT_FOREARM'], '右前臂': ['RIGHT_FOREARM'],
    '左大腿': ['LEFT_THIGH'], '右大腿': ['RIGHT_THIGH'],
    '左小腿': ['LEFT_SHIN'], '右小腿': ['RIGHT_SHIN'],
    '左脚': ['LEFT_FOOT'], '右脚': ['RIGHT_FOOT'],
    '左臂': leftArm, '右臂': rightArm, '左腿': leftLeg, '右腿': rightLeg
  };
  const bilateral = ['手', '上臂', '前臂', '大腿', '小腿', '脚', '臂', '腿'];
  const aliases = Object.fromEntries(bilateral.map(label => ['双' + label, label]));
  const scopeAliases = {WHOLE_BODY: '全身', HANDS: '手', HANDS_BILATERAL: '手'};
  function canonicalRegion(label) {
    if (typeof label !== 'string') return null;
    const canonical = aliases[label] || scopeAliases[label] || label;
    return Object.prototype.hasOwnProperty.call(selectors, canonical) ? canonical : null;
  }
  function expandRegion(label) {
    const canonical = canonicalRegion(label);
    return canonical === null ? null : selectors[canonical].slice();
  }
  function isStrictSubset(a, b) {
    return a.length < b.length && a.every(id => b.includes(id));
  }
  function resolveAssignments(clauses) {
    if (!Array.isArray(clauses)) throw new TypeError('clauses must be an array');
    const expanded = [], unknownSelectors = [], conflicts = [], assignments = {};
    clauses.forEach((clause, index) => {
      if (!clause || ['operator', 'terminal'].includes(clause.t)) return;
      // Object-relation clauses require a separate embodiment; never assume full body.
      if (clause.obj || clause.type === 'OBJECT_RELATION') return;
      const label = clause.r || clause.region || clause.body;
      const ids = expandRegion(label);
      if (!ids) unknownSelectors.push({index, selector: label == null ? null : label});
      else expanded.push({index, ids, canonical: canonicalRegion(label)});
    });
    allAtoms.forEach(atom => {
      const candidates = expanded.filter(item => item.ids.includes(atom));
      const specific = candidates.filter(item => !candidates.some(other => isStrictSubset(other.ids, item.ids)));
      if (specific.length === 1) assignments[atom] = specific[0].index;
      else if (specific.length > 1) conflicts.push({atom, clauseIndices: specific.map(item => item.index), reason: 'UNRESOLVED_OVERLAP'});
    });
    return {valid: conflicts.length === 0 && unknownSelectors.length === 0, assignments, conflicts, unknownSelectors};
  }
  const arcOrders = {
    YIN: ['勾', '漂亮', '熟', '滑', '润', '顺', '嫩', '柔', '娇', '姣', '骚', '爽', '作', '酥', '爆', '掉'],
    YANG: ['闷', '沉', '猛', '糙', '邪', '痞', '寸', '冲', '炸']
  };
  const controls = {
    '掉': {kind: 'SPHERE_TERMINAL_HEAD', scope: 'SELECTED_BODY', boundary: 'UNIT_END', during: 'ORDINAL_MIDPOINT_V1', postState: 'UNKNOWN', restart: 'EXPLICIT_NEW_ASSIGNMENT', recovery: 0, source: 'A05 §13.2; 08 §9.6'},
    '炸': {kind: 'SPHERE_TERMINAL_HEAD', scope: 'SELECTED_BODY', boundary: 'UNIT_END', during: 'ORDINAL_MIDPOINT_V1', postState: 'UNKNOWN', restart: 'EXPLICIT_NEW_ASSIGNMENT', recovery: 0, source: 'A05 §13.2; 08 §9.6'},
    '∅': {kind: 'GLOBAL_EXIT', scope: 'WHOLE_SEGMENT', boundary: 'EXPLICIT_EVENT', during: 'NOT_APPLICABLE', postState: 'EXITED', restart: 'NEW_SEGMENT_REQUIRED', includeInFiniteStatistics: false, energyOrderSentinel: 'NEGATIVE_INFINITY', recovery: 0, source: '08 §6.8'},
    '空': {kind: 'AVAILABLE_EMPTY_STATE', scope: 'EXPLICIT_TARGET_REQUIRED', boundary: 'EXPLICIT_EVENT', during: 'UNKNOWN', postState: 'EMPTY_WITH_UNKNOWN_PROXY', restart: 'EXPLICIT_NEW_ASSIGNMENT', recovery: 0, source: '02【空】; A05 §3.2'},
    '停': {kind: 'TRACK_STOP', scope: 'EXPLICIT_TARGET_REQUIRED', boundary: 'EXPLICIT_EVENT', during: 'UNKNOWN', postState: 'HELD_STATE_WITH_UNKNOWN_PROXY', restart: 'EXPLICIT_NEW_ASSIGNMENT', recovery: 0, source: '02【停】; 08 §14.3'},
    '息': {kind: 'SETTLE_OR_REST', scope: 'EXPLICIT_TARGET_REQUIRED', boundary: 'EXPLICIT_EVENT', during: 'UNKNOWN', postState: 'UNKNOWN', restart: 'EXPLICIT_NEW_ASSIGNMENT', recovery: 0, source: '02【息】; A05 §5.2'},
    '寂': {kind: 'LOW_OBSERVABILITY', scope: 'EXPLICIT_TARGET_REQUIRED', boundary: 'EXPLICIT_EVENT', during: 'UNKNOWN', postState: 'UNKNOWN', restart: 'EXPLICIT_NEW_ASSIGNMENT', recovery: 0, source: '02【寂】'},
    '收': {kind: 'CONTROLLED_GATHERING', scope: 'EXPLICIT_TARGET_REQUIRED', boundary: 'EXPLICIT_EVENT', during: 'UNKNOWN', postState: 'UNKNOWN', restart: 'EXPLICIT_NEW_ASSIGNMENT', recovery: 0, source: '02【收】'},
    '乱': {kind: 'ORGANIZATION_LOSS', scope: 'EXPLICIT_TARGET_REQUIRED', boundary: 'EXPLICIT_EVENT', during: 'UNKNOWN', postState: 'UNKNOWN', restart: 'EXPLICIT_NEW_ASSIGNMENT', recovery: 0, source: '02【乱】'},
    '蓄': {kind: 'STORAGE_CONTROL', scope: 'EXPLICIT_TARGET_REQUIRED', boundary: 'EXPLICIT_EVENT', during: 'UNKNOWN', postState: 'UNKNOWN_STORAGE', storageModes: ['STATIC_ACCUMULATION', 'CAPTURE_RELAUNCH', 'MIXED_STORAGE'], restart: 'EXPLICIT_STORAGE_MODEL_REQUIRED', recovery: 0, source: '08 §6.7; A05 §5.2'}
  };
  function controlFor(glyph) { return controls[glyph] ? clone(controls[glyph]) : null; }
  const defaultProfile = {
    schema: 'TRIAXIS_ANALYSIS_PROFILE_V1', version: VERSION, profile_id: DEFAULT_PROFILE_ID,
    label: '21通道等权 · 单位步 · 质地正交模拟', status: 'SIMULATED', empirical: false,
    source: ['A05-v0.2.0 §3–5, §8.2, §13', '08 §6.6.3–6.8, §14', 'UI v1.9.8 REGIONS/SIDED'],
    assumptions: [
      '计算通道互斥，21通道等权是作品分析约定，不是解剖质量或人体耗能比例。',
      '头姿和面部依现有选择器分别表示；面部包含目光通道，目光不计入面部其余通道。',
      '未填秒数的合法句按另选情景每句1步，不回写秒数；初始不活动零态只属于本模拟。',
      '普通未点名轨以分段保持延续；掉、炸后的未指定状态未知，不自动跳至空、零或退出。',
      '修饰默认使用质地正交模拟，不为修饰另加能量；用户可改用另有明示参数的模型。',
      '恢复默认为0，所有控制字均不自动返还预算。'
    ],
    bodyOntologyId: 'UI198_DISJOINT_CHANNELS_21_V1', atoms: clone(atoms), selectors: clone(selectors),
    bodyWeights: Object.fromEntries(allAtoms.map(id => [id, 1 / allAtoms.length])),
    monitorScope: '全身', budgetScope: '全身',
    initialState: {kind: 'INACTIVE', amplitude: 0, energy: 0, potential: 0, source: 'NAMED_SIMULATION'},
    timing: {mode: 'SIMULATED_UNIT_STEP', unitDuration: 1, unit: 'step', interpolation: 'PIECEWISE_CONSTANT', firstRate: null},
    optionalSeconds: {optional: true, sameSentenceStart: 'SIMULTANEOUS', defaultSentenceDuration: 'MAX_CLAUSE_DURATION', manualSentenceDuration: true, localEndState: 'UNKNOWN_UNLESS_EXPLICIT', source: 'USER_DECISION_2026-09-07'},
    amplitude: {mode: 'SIMULATED_CONSTANT', default: 1},
    persistence: {ordinary: 'HOLD_PREVIOUS', terminalHeads: 'UNKNOWN_AFTER_UNIT', unknownInitial: 'PROPAGATE_UNKNOWN'},
    ordinalModel: 'ORDINAL_MIDPOINT_V1', arcOrders: clone(arcOrders), controls: clone(controls),
    composition: {defaultModel: 'TEXTURE_CONTEXT', allowedModels: ['TEXTURE_CONTEXT'], status: 'SIMULATED', source: 'A05 §8.2', order: ['PRE_TEXTURE', 'HEAD', 'POST_TEXTURE'], amplitudeGate: null, coactivationWeights: null, storageTransfer: null},
    budget: {model: 'REFERENCE_SIMULATION_0.1', parametersStatus: 'ASSIGNED_SIMULATION', coefficientSource: 'A05 §5.2 REFERENCE_SIMULATION_0.1', timeUnit: 'step', initial: 1, capacity: 1, maxOverdraft: 1, kappa: 0.08, lambdaV: 0.25, lambdaP: 0, recovery: 0, recoveryEvents: [], costUnit: 'planning_budget_per_step', accounting: 'DEBIT_CHECK_THEN_RECOVER', clampAtZero: false, peakOrganizationModel: null, reserveTarget: 0.25, overdraftTargetFraction: 0.75, targetSource: 'ENGINEERING_TARGET_EXAMPLE_V1; constraints from A05 §5.3'},
    features: {id: 'REFERENCE_FEATURES_0.2', scoreWeights: {budget: 0.40, surprise: 0.25, rhetoric: 0.20, transition: 0.15}, noveltyWeights: {head: 0.35, arc: 0.25, body: 0.20, parallel: 0.20}, recentUnits: 3, candidateScoreBand: 0.15, diversityPenalty: 0.10, maxSuggestions: 4, unknownSupport: 'INELIGIBLE'},
    numeric: {epsilon: 1e-10, source: 'ENGINEERING_TOLERANCE_V1'}
  };
  const secondsProfile = clone(defaultProfile);
  secondsProfile.profile_id = 'PROJECT_SECONDS_EQUAL21_TEXTURE_V1';
  secondsProfile.label = '作品指定秒数 · 21通道等权 · 质地正交模拟';
  secondsProfile.assumptions = defaultProfile.assumptions.filter(text => !text.includes('每句1步')).concat(['采用作品明确指定的秒数；初始零态、振幅和等权仍是模拟。每秒成本系数未给定，预算保持未知。']);
  secondsProfile.timing = {mode: 'PROJECT_ASSIGNED', unitDuration: null, unit: 's', interpolation: 'PIECEWISE_CONSTANT', firstRate: null};
  secondsProfile.budget = {...secondsProfile.budget, model: 'SECONDS_COST_UNASSIGNED_V1', parametersStatus: 'UNASSIGNED', coefficientSource: null, timeUnit: 's', costUnit: 'planning_budget_per_second', kappa: null, lambdaV: null};
  const profiles = {[DEFAULT_PROFILE_ID]: defaultProfile, [secondsProfile.profile_id]: secondsProfile};
  function getProfile(id = DEFAULT_PROFILE_ID) {
    if (!profiles[id]) throw new RangeError('Unknown analysis profile: ' + id);
    return clone(profiles[id]);
  }
  function merge(base, patch) {
    const result = clone(base);
    Object.keys(patch).forEach(key => {
      if (['__proto__', 'prototype', 'constructor'].includes(key)) throw new TypeError('Unsafe configuration key');
      const value = patch[key];
      result[key] = value && typeof value === 'object' && !Array.isArray(value) && result[key] && typeof result[key] === 'object' && !Array.isArray(result[key]) ? merge(result[key], value) : clone(value);
    });
    return result;
  }
  function validateProfile(profile) {
    const errors = [];
    const finite = (value, name, min = 0, max = Infinity) => {
      if (!Number.isFinite(value) || value < min || value > max) errors.push(name + ' must be finite in [' + min + ', ' + max + ']');
    };
    if (!profile || typeof profile !== 'object') return {valid: false, errors: ['profile must be an object']};
    if (profile.schema !== 'TRIAXIS_ANALYSIS_PROFILE_V1') errors.push('unsupported schema');
    if (typeof profile.profile_id !== 'string' || !profile.profile_id) errors.push('profile_id required');
    if (profile.status !== 'SIMULATED' || profile.empirical !== false) errors.push('this configuration supports explicitly simulated profiles only');
    if (profile.bodyOntologyId !== defaultProfile.bodyOntologyId || JSON.stringify(profile.atoms) !== JSON.stringify(atoms) || JSON.stringify(profile.selectors) !== JSON.stringify(selectors)) errors.push('body ontology requires a new registered version');
    const weights = profile.bodyWeights || {};
    if (Object.keys(weights).length !== allAtoms.length || Object.keys(weights).some(id => !allAtoms.includes(id))) errors.push('bodyWeights must exactly cover the registered atoms');
    allAtoms.forEach(id => finite(weights[id], 'bodyWeights.' + id, 0, 1));
    const epsilon = profile.numeric && profile.numeric.epsilon;
    finite(epsilon, 'numeric.epsilon', Number.EPSILON, 1e-4);
    if (Math.abs(Object.values(weights).reduce((sum, value) => sum + value, 0) - 1) > (epsilon || 1e-10)) errors.push('bodyWeights must sum to 1');
    if (!expandRegion(profile.monitorScope) || !expandRegion(profile.budgetScope)) errors.push('registered monitorScope and budgetScope required');
    if (profile.budgetScope !== '全身' && profile.budgetScope !== 'WHOLE_BODY') errors.push('work budget must use the whole body');
    const secondsMode = profile.timing && profile.timing.mode === 'PROJECT_ASSIGNED' && profile.timing.unit === 's';
    const stepMode = profile.timing && profile.timing.mode === 'SIMULATED_UNIT_STEP' && profile.timing.unit === 'step';
    if (!secondsMode && !stepMode) errors.push('registered unit-step or project-seconds mode required');
    if (profile.timing && (profile.timing.interpolation !== 'PIECEWISE_CONSTANT' || profile.timing.firstRate !== null)) errors.push('registered interpolation and first-rate contract required');
    if (stepMode) finite(profile.timing.unitDuration, 'timing.unitDuration', Number.MIN_VALUE);
    if (secondsMode && profile.timing.unitDuration !== null) errors.push('seconds mode does not invent a universal sentence duration');
    if (JSON.stringify(profile.persistence) !== JSON.stringify(defaultProfile.persistence)) errors.push('unassigned-track and terminal unknown policies are fixed for this model');
    if (JSON.stringify(profile.optionalSeconds) !== JSON.stringify(defaultProfile.optionalSeconds)) errors.push('optional seconds follow the separately registered user decision');
    if (!profile.amplitude || !['SIMULATED_CONSTANT','PROJECT_SHARED_GLOBAL_INTERVAL'].includes(profile.amplitude.mode)) errors.push('explicit amplitude mode required');
    finite(profile.amplitude && profile.amplitude.default, 'amplitude.default', 0, 1);
    if(profile.amplitude?.mode==='PROJECT_SHARED_GLOBAL_INTERVAL'){
      const a=profile.amplitude;finite(a.lower,'amplitude.lower',0,1);finite(a.upper,'amplitude.upper',0,1);
      if(a.lower>a.upper)errors.push('amplitude.lower must not exceed upper');
      if(typeof a.parameterId!=='string'||!a.parameterId.trim()||typeof a.source!=='string'||!a.source.trim())errors.push('shared amplitude interval requires stable parameterId and source');
    }
    const initial = profile.initialState;
    if (!initial || !['INACTIVE', 'UNKNOWN'].includes(initial.kind)) errors.push('initialState kind must be INACTIVE or UNKNOWN');
    else if (initial.kind === 'INACTIVE' && (initial.amplitude !== 0 || initial.energy !== 0 || initial.potential !== 0)) errors.push('INACTIVE simulation requires explicit zero state');
    else if (initial.kind === 'UNKNOWN' && ['amplitude', 'energy', 'potential'].some(key => initial[key] !== null)) errors.push('UNKNOWN initial state requires null values');
    const budget = profile.budget || {};
    ['capacity', 'maxOverdraft', 'lambdaP', 'recovery', 'reserveTarget', 'overdraftTargetFraction'].forEach(key => finite(budget[key], 'budget.' + key));
    if (budget.timeUnit !== (secondsMode ? 's' : 'step')) errors.push('budget coefficient units must match analysis time');
    if (secondsMode && budget.parametersStatus === 'UNASSIGNED') {
      if (budget.kappa !== null || budget.lambdaV !== null || budget.coefficientSource !== null) errors.push('unassigned seconds budget must preserve null coefficients and source');
    } else {
      finite(budget.kappa, 'budget.kappa'); finite(budget.lambdaV, 'budget.lambdaV');
      if (budget.parametersStatus !== 'ASSIGNED_SIMULATION' || !budget.coefficientSource) errors.push('assigned cost coefficients require explicit simulation source');
      if (secondsMode && budget.model === 'REFERENCE_SIMULATION_0.1') errors.push('unit-step reference model cannot be reclassified as per-second');
    }
    finite(budget.initial, 'budget.initial', -(budget.maxOverdraft || 0), budget.capacity);
    if (!(budget.capacity + budget.maxOverdraft > 0)) errors.push('budget matching denominator must be positive');
    if (budget.reserveTarget > budget.capacity || budget.overdraftTargetFraction > 1) errors.push('budget targets exceed configured limits');
    if (budget.lambdaP !== 0 && !budget.peakOrganizationModel) errors.push('nonzero lambdaP requires a registered organization model');
    if (budget.recovery !== 0) errors.push('automatic recovery is undefined; use explicit recoveryEvents');
    if (!Array.isArray(budget.recoveryEvents)) errors.push('recoveryEvents must be an array');
    else {
      const ids = new Set();
      budget.recoveryEvents.forEach(event => {
        if (!event || typeof event.id !== 'string' || !event.id || ids.has(event.id)) errors.push('recovery event IDs must be nonempty and unique');
        else ids.add(event.id);
        finite(event && event.amount, 'recovery event amount');
        if (!event || !event.source || !(event.sentenceId || event.boundaryId)) errors.push('recovery event needs source and sentenceId (boundaryId legacy alias)');
        if (event && event.at !== undefined) finite(event.at, 'recovery event at');
      });
    }
    if (budget.clampAtZero !== false || budget.accounting !== 'DEBIT_CHECK_THEN_RECOVER') errors.push('budget accounting must retain intermediate overdraft');
    if (profile.ordinalModel !== 'ORDINAL_MIDPOINT_V1' || JSON.stringify(profile.arcOrders) !== JSON.stringify(arcOrders)) errors.push('published arc identity/order is immutable');
    if (JSON.stringify(profile.controls) !== JSON.stringify(controls)) errors.push('control contract changes require a newly registered model');
    if (!profile.composition || profile.composition.defaultModel !== 'TEXTURE_CONTEXT' || JSON.stringify(profile.composition.allowedModels) !== '["TEXTURE_CONTEXT"]' || JSON.stringify(profile.composition.order) !== '["PRE_TEXTURE","HEAD","POST_TEXTURE"]' || profile.composition.amplitudeGate !== null || profile.composition.coactivationWeights !== null || profile.composition.storageTransfer !== null) errors.push('only the registered TEXTURE_CONTEXT simulation is executable in this profile');
    const features = profile.features || {};
    if (features.unknownSupport !== 'INELIGIBLE') errors.push('unknown transition support cannot receive invented confidence');
    ['scoreWeights', 'noveltyWeights'].forEach(field => {
      const expectedKeys = Object.keys(defaultProfile.features[field]);
      const actualKeys = Object.keys(features[field] || {});
      if (actualKeys.length !== expectedKeys.length || actualKeys.some(key => !expectedKeys.includes(key))) errors.push('features.' + field + ' must use registered terms');
      const values = Object.values(features[field] || {});
      values.forEach(value => finite(value, 'features.' + field, 0, 1));
      if (!values.length || Math.abs(values.reduce((a, b) => a + b, 0) - 1) > (epsilon || 1e-10)) errors.push('features.' + field + ' must sum to 1');
    });
    if (!Number.isInteger(features.recentUnits) || features.recentUnits < 1) errors.push('recentUnits must be positive integer');
    if (!Number.isInteger(features.maxSuggestions) || features.maxSuggestions < 1 || features.maxSuggestions > 4) errors.push('maxSuggestions must be between 1 and 4');
    finite(features.candidateScoreBand, 'features.candidateScoreBand', 0, 1);
    finite(features.diversityPenalty, 'features.diversityPenalty', 0, 1);
    return {valid: errors.length === 0, errors};
  }
  function createProfile(overrides = {}, baseId = DEFAULT_PROFILE_ID) {
    const next = merge(getProfile(baseId), overrides);
    if (Object.keys(overrides).length && next.profile_id === baseId) next.profile_id = baseId + '_CUSTOM';
    const result = validateProfile(next);
    if (!result.valid) throw new TypeError(result.errors.join('; '));
    return next;
  }
  return freeze({VERSION, DEFAULT_PROFILE_ID, atoms, selectors, aliases, bilateral, arcOrders, controls, profiles, canonicalRegion, expandRegion, resolveAssignments, controlFor, getProfile, createProfile, validateProfile});
});
