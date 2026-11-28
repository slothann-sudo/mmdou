import { guardClassificationMetrics, guardClassificationTiming, singleResponseMetrics, SINGLE_RESPONSE_RULE_VERSION, type GuardClassification } from './guardClassification.ts'
import type { FormalRecord } from '../main'
import { DUAL_ANCHOR_EXPERIMENT_ID, dualAnchorBOrder, dualAnchorCondition } from './dualAnchorExperiment.ts'

export type ExportCell = string | number | boolean | null
export type ExportRow = Record<string, ExportCell>
type Field = { key: string; label: string; type: string; unit: string; definition: string; source: string; missing: string }
const field = (key: string, label: string, type: string, unit: string, definition: string, source: string, missing = '不适用或原始记录缺失时留空'): Field => ({ key, label, type, unit, definition, source, missing })

export const identityFields = [
  field('participant_id', '被试编号', '文本', '', '被试唯一编号', '试次记录'),
  field('experiment_id', '实验模块ID', '文本', '', '双锚点实验模块标识', '新版条件配置'),
  field('condition_id', '实验条件编号', '文本', '', 'G01—G08', '新版条件配置'),
  field('support_strategy', '支持策略编码', '文本', '', 'none／target／event／dual', '新版条件配置'),
  field('support_strategy_name', '支持策略名称', '文本', '', '无支持／目标锚点／事件锚点／双锚点联合支持', '新版条件配置'),
  field('target_anchor_enabled', '目标锚点启用', '布尔', '', '目标锚点是否启用', '新版条件配置'),
  field('event_anchor_enabled', '事件锚点启用', '布尔', '', '事件锚点是否启用', '新版条件配置'),
  field('uav_load', 'UAV负荷', '文本', '', 'low＝低负荷；high＝高负荷', '新版条件配置'),
]
export const classificationMetricFields = [
  field('guard_event_count', '正式进入事件总数', '整数', '次', '正式进入的不同小球数', '警戒区分类记录'),
  field('guard_target_count', '关键目标进入数量', '整数', '个', '正式进入的关键目标数量', '警戒区分类记录'),
  field('guard_other_count', '其他球进入数量', '整数', '个', '正式进入的其他球数量', '警戒区分类记录'),
  field('first_classification_correct_count', '首次分类正确数量', '整数', '次', '首次有效点击正确的事件数', '警戒区分类记录'),
  field('first_classification_accuracy_pct', '首次分类正确率', '数值', '%', '首次正确事件数／正式进入事件总数×100', '警戒区分类记录'),
  field('final_classification_correct_count', '最终正确分类数量', '整数', '次', '有效窗口内正确分类的事件数', '警戒区分类记录'),
  field('final_classification_completion_pct', '最终分类完成率', '数值', '%', '最终正确事件数／正式进入事件总数×100', '警戒区分类记录'),
  field('wrong_classification_click_count', '错误分类点击次数', '整数', '次', '累计全部有效错误点击', '警戒区分类记录'),
  field('first_response_mean_s', '平均首次响应时间', '数值', '秒', '各有首次有效点击事件的首次点击时间减进入时间的平均值', '警戒区分类记录'),
  field('correct_classification_mean_s', '平均正确分类响应时间', '数值', '秒', '各成功事件的正确点击时间减进入时间的平均值', '警戒区分类记录'),
  field('first_response_sample_count', '首次响应有效样本数', '整数', '次', '存在首次有效点击的事件数', '警戒区分类记录'),
  field('correct_response_sample_count', '正确分类有效样本数', '整数', '次', '成功正确分类的事件数', '警戒区分类记录'),
  field('unsuccessful_classification_count', '未成功分类事件数', '整数', '次', '有效窗口关闭前没有正确点击的事件数', '警戒区分类记录'),
  field('first_classification_wrong_count', '首次分类错误事件数', '整数', '次', '首次有效点击错误的事件数', '警戒区分类记录'),
  field('unanswered_classification_count', '未响应事件数', '整数', '次', '没有有效点击的事件数', '警戒区分类记录'),
]
export const legacyMotMetricKeys = new Set([
  'remaining_target_count', 'final_identification_accuracy_pct', 'final_correct_identification_count',
  'final_incorrect_identification_count', 'final_identification_duration_s', 'valid_target_entry_event_count',
  'correct_target_entry_event_count', 'warning_target_accuracy_pct', 'warning_correct_click_count',
  'warning_false_click_count', 'critical_target_response_time_s',
])
const singleResponseMetricFields = [
  field('classification_correct_count', '分类正确事件数', '整数', '次', '按键与身份一致的事件数', '警戒区分类记录'),
  field('classification_wrong_count', '分类错误事件数', '整数', '次', '已有效点击但按键错误的事件数', '警戒区分类记录'),
  field('classification_accuracy_pct', '分类正确率', '数值', '%', '正确事件数／正式进入事件总数×100', '警戒区分类记录'),
  field('classification_response_pct', '分类响应率', '数值', '%', '已响应事件数／正式进入事件总数×100', '警戒区分类记录'),
  field('classification_mean_s', '平均分类响应时间', '数值', '秒', '全部有效响应的平均时长，包含正确和错误', '警戒区分类记录'),
  field('response_sample_count', '全部响应有效样本数', '整数', '次', '有效点击的事件数', '警戒区分类记录'),
]
export const metricFields = [
  ...singleResponseMetricFields,
  ...classificationMetricFields,
  field('remaining_target_count', '剩余目标数', '整数', '个', '初始真实目标数－动态阶段已移除的不同真实目标数', 'dualAnchorMot.finalIdentification'),
  field('final_identification_accuracy_pct', '目标指认正确率', '数值', '%', '正确指认数／剩余目标数×100', 'dualAnchorMot.finalIdentification', '剩余目标数为0时留空'),
  field('final_correct_identification_count', '正确指认数', '整数', '个', '最终指认阶段正确选择的剩余真实目标数', 'dualAnchorMot.finalIdentification'),
  field('final_incorrect_identification_count', '错误指认数', '整数', '个', '最终指认阶段错误选择的干扰球数', 'dualAnchorMot.finalIdentification'),
  field('final_identification_duration_s', '指认用时', '数值', '秒', '最终指认提交时间－开始时间', 'dualAnchorMot.finalIdentification'),
  field('valid_target_entry_event_count', '关键目标进入次数', '整数', '次', '唯一关键目标的实测进圈次数，正常完成试次为 1', 'dualAnchorMot.guardRecognition.events'),
  field('correct_target_entry_event_count', '正确响应进入事件数', '整数', '次', '已正确处理的有效目标进入事件数', 'dualAnchorMot.guardRecognition.events'),
  field('warning_target_accuracy_pct', '警戒目标识别正确率', '数值', '%', '正确响应进入事件数／有效目标进入事件总数×100', 'dualAnchorMot.guardRecognition', '无有效目标进入事件时留空'),
  field('warning_correct_click_count', '正确点击次数', '整数', '次', '动态MOT阶段有效正确点击次数', 'dualAnchorMot.guardRecognition'),
  field('warning_false_click_count', '误点次数', '整数', '次', '动态MOT阶段错误点击干扰球次数；不含标记操作', 'dualAnchorMot.guardRecognition'),
  field('critical_target_response_time_s', '关键目标响应时长', '数值', '秒', '唯一关键目标的正确点击时间 T2－正式进圈时间 T1', 'dualAnchorMot.guardRecognition.events', '无正确响应时留空'),
  field('uav_safe_corridor_rate_pct', '安全航道保持率', '数值', '%', 'UAV处于SAFE状态的时长占任务时长比例', 'attentionLoadData.uavStability'),
  field('uav_mean_lateral_deviation', '平均横向偏移量', '数值', '归一化航道半宽', '现有UAV结果对象的averageDeviation；不换算为物理单位', 'attentionLoadData.uavStability'),
  field('uav_deviation_time_ratio_pct', '偏航时间占比', '数值', '%', 'WARNING＋DANGER时长／UAV任务时长×100', 'attentionLoadData.uavStability'),
  field('uav_mean_correction_reaction_time_s', '平均修正反应时', '数值', '秒', '有效首次正确修正反应时的平均值', 'attentionLoadData.uavStability', '无有效修正反应时留空'),
  field('uav_safe_zone_exit_count', '安全区偏离事件次数', '整数', '次', '由SAFE离开的独立事件数', 'attentionLoadData.uavStability'),
  field('uav_ad_keypress_count', 'A/D按键总次数', '整数', '次', '系统接受的A/D按键总次数', 'attentionLoadData.uavStability'),
  field('uav_danger_duration_s', '危险区累计时长', '数值', '秒', 'DANGER 累计时长', 'attentionLoadData.uavStability'),
  field('uav_danger_rate_pct', '危险区时间占比', '数值', '%', 'DANGER 时长占任务时长比例', 'attentionLoadData.uavStability'),
  field('uav_task_duration_s', 'UAV任务时长', '数值', '秒', '实际UAV控制任务时长', 'attentionLoadData.uavStability'),
  field('uav_deviation_duration_s', 'UAV偏航时长', '数值', '秒', 'WARNING与DANGER累计时长', 'attentionLoadData.uavStability'),
  field('target_mark_count', '最终目标标记数', '整数', '个', '标记锁定时仍被标记的球数', 'dualAnchorData.targetMarking'),
  field('target_mark_correct_count', '正确标记数', '整数', '个', '最终标记集合中的真实目标数', 'dualAnchorData.targetMarking'),
  field('target_mark_incorrect_count', '错误标记数', '整数', '个', '最终标记集合中的干扰球数', 'dualAnchorData.targetMarking'),
  field('target_mark_accuracy_pct', '标记正确率', '数值', '%', '最终标记集合中的正确标记比例', 'dualAnchorData.targetMarking', '未标记或无标记策略时留空'),
]
export const summaryFields = [...identityFields, field('valid_trial_count', '有效试次数', '整数', '次', '同一被试、条件和任务规则版本的正式完成试次数', '试次明细'), field('completion_status', '完成状态', '文本', '', '已完成试次的汇总状态', '试次记录'), ...metricFields]
const sceneFields = [
  field('scene_version', '场景版本', '文本', '', 'A 或 B；历史记录未标注时留空', '试次记录'),
  field('scene_config_version', '场景配置版本', '文本', '', '实际播放的场景配置版本', '试次记录'),
  field('scene_config_hash', '场景校验值', '文本', '', '实际播放的场景配置校验值', '试次记录'),
]
export const trialFields = [...identityFields, ...sceneFields, field('trial_id', '试次编号', '文本', '', '同条件内试次唯一编号', '试次记录'), field('trial_start_time', '实验开始时间', '文本', 'ISO 8601', '试次开始绝对时间', 'dualAnchorData'), field('trial_end_time', '实验结束时间', '文本', 'ISO 8601', '试次结束绝对时间', 'dualAnchorData'), field('completion_status', '完成状态', '文本', '', '正式试次完成状态', '试次记录'), ...metricFields]
const eventFields = [...identityFields.slice(0, 3), field('trial_id', '试次编号', '文本', '', '所属试次', '试次记录'), field('event_id', '警戒事件ID', '文本', '', '被试＋条件＋试次＋事件序号的复合唯一ID', 'guardRecognition.events'), field('ball_id', '小球ID', '整数', '', '稳定小球ID', 'guardRecognition.events'), field('zone_id', '警戒区ID', '文本', '', '正式进入的警戒区', 'guardRecognition.events'), field('ball_type', '小球类型', '文本', '', 'target 或 distractor', 'guardRecognition.events'), field('is_target_ball', '是否真实目标', '布尔', '', '目标球为true', 'guardRecognition.events'), field('formal_zone_entry_time_ms', '正式进入时间', '数值', '毫秒', '分类版为有效试次经过毫秒，旧版为 performance.now 毫秒', 'guardRecognition.events'), field('formal_zone_exit_time_ms', '正式离开时间', '数值', '毫秒', '分类版记录实际离开时刻，正确分类移除或旧记录留空', 'guardRecognition.events', '原始记录未提供时留空'), field('response_window_end_time_ms', '响应窗口结束时间', '数值', '毫秒', '分类版记录正确分类、离开警戒区或结束运动的时刻', 'guardRecognition.events', '原始记录未提供时留空'), field('response_click_time_ms', '正确响应时间戳', '数值', '毫秒', '分类版为有效试次经过毫秒，旧版为 performance.now 毫秒', 'guardRecognition.events'), field('was_correctly_handled', '是否正确处理', '布尔', '', '事件是否被正确点击', 'guardRecognition.events'), field('response_time_s', '正确响应时长', '数值', '秒', '正确点击－正式进入', 'guardRecognition.events', '未正确响应时留空')]
const clickFields = [...identityFields.slice(0, 3), field('trial_id', '试次编号', '文本', '', '所属试次', '试次记录'), field('interaction_type', '交互类型', '文本', '', 'guard_click／target_mark／target_unmark', '原始点击日志'), field('ball_id', '小球ID', '整数', '', '稳定小球ID', '原始点击日志'), field('click_time_ms', '点击时间', '数值', '毫秒', 'guard_classification 使用有效试次经过毫秒，其他记录使用 performance.now 毫秒', '原始点击日志'), field('task_phase', '任务阶段', '文本', '', 'pre_uav／during_uav／post_uav／marking', '原始点击日志'), field('click_result', '点击结果', '文本', '', 'correct／wrong／invalid／mark／unmark', '原始点击日志'), field('related_event_id', '关联正式进圈事件', '文本', '', '分类版的每次有效点击均关联进圈事件，旧版仅保留可关联的正确响应', 'guardRecognition.events', '无确定关联时留空')]
const uavEventFields = [...identityFields.slice(0, 3), field('trial_id', '试次编号', '文本', '', '所属试次', '试次记录'), field('event_id', 'UAV偏航事件ID', '整数', '', '本试次偏航事件序号', 'uavStability.driftWindows'), field('scheduled_start_s', '计划开始时间', '数值', '任务开始后秒', '偏航窗口预定开始时刻', 'uavStability.driftWindows'), field('scheduled_end_s', '计划结束时间', '数值', '任务开始后秒', '偏航窗口预定结束时刻', 'uavStability.driftWindows'), field('triggered_at_ms', '实际开始时间', '数值', 'performance.now毫秒', '首次进入该事件的统一时钟时间', 'uavStability.driftWindows'), field('ended_at_ms', '实际结束时间', '数值', 'performance.now毫秒', '离开该事件的统一时钟时间', 'uavStability.driftWindows'), field('direction', '偏航方向', '整数', '', '-1左／1右；沿用运行时实际方向', 'uavStability.driftWindows'), field('deviation_type', '扰动类型', '文本', '', 'normal／enhanced', 'uavStability.driftWindows'), field('base_drift_strength', '基础扰动强度', '数值', '模型参数', '原有高负荷事件强度', 'uavStability.driftWindows'), field('actual_drift_strength', '实际扰动强度', '数值', '模型参数', '当前事件采用的强度', 'uavStability.driftWindows'), field('amplitude_multiplier', '幅度倍率', '数值', '倍', '强扰动事件的强度倍率', 'uavStability.driftWindows'), field('speed_multiplier', '速度倍率', '数值', '倍', '强扰动事件的环境推进倍率', 'uavStability.driftWindows'), field('observed_peak_deviation', '实测最大偏移', '数值', '归一化航道半宽', '当前事件实际达到的最大绝对偏移', 'uavStability.driftWindows'), field('observed_peak_speed', '实测最大速度', '数值', '归一化航道半宽/秒', '当前事件实际横向速度峰值', 'uavStability.driftWindows')]
uavEventFields.push(
  field('record_type', '记录类型', '文本', '', 'disturbance / position / departure / correction / zone_transition', 'UAV 原始记录'),
  field('at_ms', '事件时间', '数值', '毫秒', '单调时钟时间戳', 'UAV 原始记录'),
  field('elapsed_s', '任务经过时间', '数值', '秒', 'UAV 任务内时间', 'UAV 原始记录'),
  field('center_x', '无人机中心位置', '数值', '像素', '无人机横坐标', 'UAV 位置记录'),
  field('deviation', '横向偏移量', '数值', '归一化航道半宽', '实际横向偏移量', 'UAV 原始记录'),
  field('zone', '区域', '文本', '', '当前区域', 'UAV 位置记录'),
  field('correction_key', '修正按键', '文本', '', 'A 向左，D 向右', 'UAV 控制记录'),
  field('correction_outcome', '修正结果', '文本', '', '首次正确修正或普通有效控制输入', 'UAV 控制记录'),
  field('previous_zone', '上一偏离区域', '文本', '', '区域切换前区域', 'UAV 区域切换记录'),
  field('correction_at_ms', '首次正确修正时间', '数值', '毫秒', '首次有效方向修正的时间戳', 'UAV 偏离记录'),
  field('reaction_s', '修正反应时', '数值', '秒', '离开安全区至首次正确修正', 'UAV 偏离记录'),
)
const anchorEventFields = [...identityFields.slice(0, 3), field('trial_id', '试次编号', '文本', '', '所属试次', '试次记录'), field('anchor_type', '锚点事件类型', '文本', '', 'target_mark／target_unmark／warning_visit／boundary_flash', '锚点行为日志'), field('ball_id', '小球ID', '整数', '', '稳定小球ID；边界闪光无对应单球时留空', '锚点行为日志'), field('zone_id', '警戒区ID', '文本', '', '预警区域；标记事件留空', '事件锚点日志'), field('start_time_ms', '开始时间', '数值', 'performance.now毫秒', '原始事件开始时间', '锚点行为日志'), field('end_time_ms', '结束时间', '数值', 'performance.now毫秒', '原始事件结束时间；标记事件留空', '锚点行为日志'), field('is_target_ball', '是否真实目标', '布尔', '', '预警对象是否目标；标记及边界闪光事件留空', '事件锚点日志')]
const classificationIdentityFields = [
  field('scene_version', '场景版本', '文本', '', 'A 或 B', '试次记录'),
  field('mot_rule_version', 'MOT规则版本', '文本', '', '区分警戒区分类与旧版任务', '试次记录'),
]
const classificationEventFields = [
  field('first_click_time_ms', '首次点击时间', '数值', '有效试次毫秒', '首次有效分类点击', '警戒区分类记录'),
  field('first_click_button', '首次点击按键', '文本', '', 'left 或 right', '警戒区分类记录'),
  field('first_click_correct', '首次分类正确', '布尔', '', '首次按键与真实身份一致', '警戒区分类记录'),
  field('first_response_time_s', '首次响应时长', '数值', '秒', '首次点击减实际进入时间', '警戒区分类记录'),
  field('wrong_click_count', '错误点击次数', '整数', '次', '该事件全部错误分类点击', '警戒区分类记录'),
  field('window_end_reason', '窗口结束原因', '文本', '', 'clicked／correct（旧版）／left_zone／mot_ended', '警戒区分类记录'),
  field('response_status', '分类状态', '文本', '', 'success／wrong_only／unanswered', '警戒区分类记录'),
]
const singleResponseEventFields = [
  field('has_response', '是否有效点击', '布尔', '', '窗口内有一次有效分类点击', '警戒区分类记录'),
  field('classification_click_time_ms', '点击时间', '数值', '毫秒', '有效试次经过时间', '警戒区分类记录'),
  field('classification_button', '点击按键', '文本', '', 'left 或 right', '警戒区分类记录'),
  field('classification_result', '分类结果', '文本', '', 'correct／wrong／unanswered', '警戒区分类记录'),
  field('classification_response_time_s', '分类响应时长', '数值', '秒', '有效点击时间减进圈时间，含错误响应', '警戒区分类记录'),
  field('removed_on_response', '点击后移除', '布尔', '', '任何有效分类点击均移除小球', '警戒区分类记录'),
]
const classificationClickFields = [
  field('mouse_button', '鼠标按键', '文本', '', 'left 或 right', '警戒区分类记录'),
  field('click_index', '事件内点击序号', '整数', '', '从 1 开始，含纠正前的错误点击', '警戒区分类记录'),
]
export const dualAnchorSheets = [
  { name: '实验汇总结果', fields: [...summaryFields, classificationIdentityFields[1]] },
  { name: '试次明细', fields: [...trialFields, classificationIdentityFields[1]] },
  { name: '警戒事件明细', fields: [...eventFields, ...classificationIdentityFields, ...classificationEventFields, ...singleResponseEventFields] },
  { name: '原始点击明细', fields: [...clickFields, ...classificationIdentityFields, ...classificationClickFields, singleResponseEventFields[4]] },
  { name: 'UAV偏航事件', fields: [...uavEventFields, ...classificationIdentityFields] },
  { name: '锚点事件', fields: [...anchorEventFields, ...classificationIdentityFields] },
] as const
const summaryDefinitions: Record<string, string> = {
  remaining_target_count: '各完成试次剩余目标数之和', final_correct_identification_count: '各试次正确指认数之和', final_incorrect_identification_count: '各试次错误指认数之和', final_identification_accuracy_pct: '正确指认数总和／剩余目标数总和×100；分母为0时留空', final_identification_duration_s: '有记录的试次指认用时算术平均，单位秒',
  valid_target_entry_event_count: '各试次实际有效进圈事件数之和', correct_target_entry_event_count: '各试次正确响应进圈事件数之和', warning_target_accuracy_pct: '正确响应事件数总和／实际有效进圈事件数总和×100', warning_correct_click_count: '各试次正确点击数之和', warning_false_click_count: '各试次误点数之和', critical_target_response_time_s: '单试次保留原值，多试次请查试次明细',
  uav_safe_corridor_rate_pct: '按实际UAV任务时长加权的安全航道保持率', uav_mean_lateral_deviation: '按实际UAV任务时长加权的平均归一化偏移', uav_deviation_time_ratio_pct: '偏航时长总和／UAV任务时长总和×100', uav_mean_correction_reaction_time_s: '全部有效安全区偏离事件首次正确修正反应时的平均值', uav_safe_zone_exit_count: '各试次安全区偏离事件数之和', uav_ad_keypress_count: '各试次有效A/D按键数之和', uav_task_duration_s: '各试次UAV任务时长之和', uav_deviation_duration_s: '各试次偏航时长之和',
  target_mark_count: '各适用试次最终标记数之和', target_mark_correct_count: '各适用试次正确标记数之和', target_mark_incorrect_count: '各适用试次错误标记数之和', target_mark_accuracy_pct: '正确标记数总和／最终标记数总和×100；分母为0时留空',
}
const dictionaryFields = [
  field('sheet_name', '所属工作表', '文本', '', '该字段出现的工作表名称', '字段说明'), field('field_name', '英文字段名', '文本', '', '数据表中的列名', '字段说明'), field('chinese_name', '中文字段名称', '文本', '', '字段的中文含义', '字段说明'), field('data_type', '数据类型', '文本', '', '文本／数值／整数／布尔', '字段说明'), field('unit', '单位', '文本', '', '字段实际使用单位', '字段说明'), field('definition', '定义或公式', '文本', '', '试次定义或跨试次汇总规则', '字段说明'), field('data_source', '数据来源', '文本', '', '原始记录或配置的来源', '字段说明'), field('missing_rule', '缺失值规则', '文本', '', '不可计算或未记录时的留空规则', '字段说明'),
]

export function completedDualAnchorRecords(records: readonly FormalRecord[], participantId: string) {
  return records.filter(record => record.participantId.trim() === participantId.trim() &&
    record.stage === 'dual-anchor' && record.experimentId === DUAL_ANCHOR_EXPERIMENT_ID && record.status === '已完成')
}

export function nextDualAnchorBCondition(records: readonly FormalRecord[], participantId: string, currentId: string | undefined) {
  const current = dualAnchorBOrder.findIndex(id => id === currentId)
  if (current < 0) return undefined
  return dualAnchorBOrder.slice(current + 1).find(id => availableDualAnchorTrialId(records, participantId, id, 'B') !== null)
}

export function availableDualAnchorTrialId(
  records: readonly FormalRecord[], participantId: string, conditionId: string, scene: 'A' | 'B',
): string | null {
  const trials = completedDualAnchorRecords(records, participantId).filter(record => record.conditionId === conditionId)
  if (scene === 'B' && trials.some(record => record.sceneVersion === 'B')) return null
  const latest = trials.reduce((max, record) => {
    const ordinal = /^T?(\d+)$/.exec(record.trialId)?.[1]
    return ordinal ? Math.max(max, Number(ordinal)) : max
  }, 0)
  return 'T' + String(latest + 1).padStart(2, '0')
}

export function dualAnchorArchiveGroups(records: readonly FormalRecord[], participantId: string) {
  const completed = completedDualAnchorRecords(records, participantId)
  return [...new Set(completed.map(record => record.conditionId))].sort().map(conditionId => ({
    conditionId,
    trials: completed.filter(record => record.conditionId === conditionId),
  }))
}

function finite(value: number | null | undefined): number | null { return typeof value === 'number' && Number.isFinite(value) ? value : null }
function sum(rows: ExportRow[], key: string): number { return rows.reduce((total, row) => total + (typeof row[key] === 'number' ? row[key] as number : 0), 0) }
function mean(values: (number | null)[]): number | null { const valid = values.filter((value): value is number => value !== null); return valid.length ? valid.reduce((total, value) => total + value, 0) / valid.length : null }
function weighted(rows: ExportRow[], value: string, weight: string): number | null { const available = rows.filter(row => typeof row[value] === 'number' && typeof row[weight] === 'number' && (row[weight] as number) > 0); const total = available.reduce((n, row) => n + (row[weight] as number), 0); return total ? available.reduce((n, row) => n + (row[value] as number) * (row[weight] as number), 0) / total : null }
function base(record: FormalRecord): ExportRow {
  const condition = dualAnchorCondition(record.conditionId)
  if (record.stage !== 'dual-anchor' || !condition || record.experimentId !== DUAL_ANCHOR_EXPERIMENT_ID || record.dualAnchorData?.experimentId !== DUAL_ANCHOR_EXPERIMENT_ID) throw new Error('记录不属于新版双锚点实验。')
  return { participant_id: record.participantId.trim(), experiment_id: condition.experimentId, condition_id: condition.id, support_strategy: condition.supportStrategy, support_strategy_name: condition.label, target_anchor_enabled: condition.targetAnchor, event_anchor_enabled: condition.eventAnchor, uav_load: condition.uavLoad }
}
export function dualAnchorTrialResult(record: FormalRecord): ExportRow {
  const mot = record.dualAnchorMot
  const flight = record.attentionLoadData?.uavStability
  if ((!mot && !record.guardClassification) || !flight || !record.dualAnchorData) throw new Error(`试次 ${record.trialId} 缺少正式结果，不能作为已完成试次导出。`)
  const final = mot?.finalIdentification, guard = mot?.guardRecognition, mark = record.dualAnchorData.targetMarking
  const identity = base(record)
  const entries = guard?.events.filter(event => event.isTarget) ?? []
  const critical = entries.length === 1 ? entries[0] : null
  const response = critical?.isCorrectlyResponded && critical.responseTimeMs !== null &&
    Number.isFinite(critical.entryTimeMs) && Number.isFinite(critical.responseTimeMs) &&
    critical.responseTimeMs >= critical.entryTimeMs ? (critical.responseTimeMs - critical.entryTimeMs) / 1000 : null
  const applicableMark = identity.target_anchor_enabled ? mark : undefined
  return { ...identity, scene_version: record.sceneVersion ?? null, scene_config_version: record.sceneConfigVersion ?? null, scene_config_hash: record.sceneConfigHash ?? null, trial_id: record.trialId, trial_start_time: record.dualAnchorData.trialStartTimestamp, trial_end_time: record.dualAnchorData.trialEndTimestamp, completion_status: record.status, mot_rule_version: record.guardClassification?.ruleVersion ?? null,
    ...(record.guardClassification ? { ...classificationMetricsForVersion(record.guardClassification.ruleVersion, record.guardClassification.events) } : {}),
    ...(final && guard ? { remaining_target_count: final.remainingTargetCount, final_identification_accuracy_pct: finite(final.identificationAccuracy), final_correct_identification_count: final.correctIdentificationCount, final_incorrect_identification_count: final.incorrectIdentificationCount, final_identification_duration_s: finite(final.identificationSeconds),
    valid_target_entry_event_count: critical ? 1 : null, correct_target_entry_event_count: critical ? Number(response !== null) : null, warning_target_accuracy_pct: critical ? 100 * Number(response !== null) : null, warning_correct_click_count: critical ? Number(response !== null) : null, warning_false_click_count: guard.wrongClickCount, critical_target_response_time_s: response } : {}),
    uav_safe_corridor_rate_pct: finite(flight.safeLaneRate), uav_mean_lateral_deviation: finite(flight.averageDeviation), uav_deviation_time_ratio_pct: finite(flight.deviationRate), uav_mean_correction_reaction_time_s: finite(flight.averageCorrectionRTSeconds), uav_safe_zone_exit_count: flight.safeDepartureEventCount, uav_ad_keypress_count: flight.totalPressCount, uav_danger_duration_s: finite(flight.dangerDurationSeconds), uav_danger_rate_pct: finite(flight.dangerZoneRate), uav_task_duration_s: flight.durationSeconds, uav_deviation_duration_s: flight.deviationDurationSeconds,
    target_mark_count: applicableMark?.finalMarkedCount ?? null, target_mark_correct_count: applicableMark?.correctMarkedCount ?? null, target_mark_incorrect_count: applicableMark?.incorrectMarkedCount ?? null, target_mark_accuracy_pct: finite(applicableMark?.markingAccuracy),
  }
}

function validate(record: FormalRecord, row: ExportRow) {
  const check = (okay: boolean, message: string) => { if (!okay) throw new Error(`${record.participantId}/${record.conditionId}/${record.trialId}：${message}`) }
  if (record.guardClassification) {
    const events = record.guardClassification.events
    if (record.guardClassification.ruleVersion === SINGLE_RESPONSE_RULE_VERSION) check(events.every(event => event.clicks.length <= 1 && (event.windowEndReason === 'clicked') === Boolean(event.clicks.length)), '单次分类响应记录不一致')
    check(events.length === 5 && new Set(events.map(event => event.ballId)).size === 5, '必须有五个不同球的正式进圈记录')
    check(Number(row.guard_target_count) >= 1 && Number(row.guard_target_count) <= 3, '关键目标进圈数量不符合规则')
  } else {
    const { finalIdentification: final, guardRecognition: guard } = record.dualAnchorMot!
    const targetEvents = guard.events.filter(event => event.isTarget)
    check(final.remainingTargetCount === final.initialTargetCount - new Set(final.removedTargetIds).size, '剩余目标数不一致')
    check(final.remainingTargetCount === 0 ? row.final_identification_accuracy_pct === null : Math.abs((row.final_identification_accuracy_pct as number) - final.correctIdentificationCount / final.remainingTargetCount * 100) < 1e-9, '最终指认正确率不一致')
    check(targetEvents.length === guard.requiredEventCount, '实际有效进圈事件数不一致')
    check(targetEvents.filter(event => event.isCorrectlyResponded).length === guard.correctEventCount, '正确响应事件数不一致')
    check(targetEvents.length === 1, '正式试次必须恰好有一条关键目标进圈记录')
    check(!targetEvents[0].isCorrectlyResponded || row.critical_target_response_time_s !== null, '关键目标正确响应缺少有效的 T1 或 T2')
  }
  const config = dualAnchorCondition(record.conditionId)!
  check(record.dualAnchorData!.supportStrategy === config.supportStrategy && record.dualAnchorData!.targetAnchorEnabled === config.targetAnchor && record.dualAnchorData!.eventAnchorEnabled === config.eventAnchor && record.dualAnchorData!.uavLoad === config.uavLoad, '条件配置与结果记录不一致')
  check(record.attentionLoadData?.uavStability?.loadLevel === config.uavLoad, 'UAV负荷与条件配置不一致')
}

function classificationMetricsForVersion(version: ExportCell, events: GuardClassification['events']) {
  return version === SINGLE_RESPONSE_RULE_VERSION ? singleResponseMetrics(events) : guardClassificationMetrics(events)
}

const retryOnlyKeys = new Set([
  'first_classification_correct_count', 'first_classification_accuracy_pct', 'final_classification_correct_count',
  'final_classification_completion_pct', 'wrong_classification_click_count', 'first_response_mean_s',
  'first_response_sample_count', 'unsuccessful_classification_count', 'first_classification_wrong_count',
  'first_click_time_ms', 'first_click_button', 'first_click_correct', 'first_response_time_s', 'wrong_click_count',
  'response_click_time_ms', 'was_correctly_handled', 'response_time_s', 'response_status', 'click_index',
])
const singleOnlyKeys = new Set([...singleResponseMetricFields, ...singleResponseEventFields].map(item => item.key))

export function includeDualAnchorExportField(key: string, trials: readonly ExportRow[]) {
  if (!trials.length) return true
  const hasSingle = trials.some(row => row.mot_rule_version === SINGLE_RESPONSE_RULE_VERSION)
  const hasOlder = trials.some(row => row.mot_rule_version !== SINGLE_RESPONSE_RULE_VERSION)
  if (singleOnlyKeys.has(key)) return hasSingle
  if (retryOnlyKeys.has(key) && !hasOlder) return false
  return !legacyMotMetricKeys.has(key) || trials.some(row => !row.mot_rule_version)
}

export function dualAnchorSingleEventResult(event: GuardClassification['events'][number]) {
  const { first, firstResponseSeconds } = guardClassificationTiming(event)
  return {
    ball_id: event.ballId, zone_id: event.zoneId, ball_type: event.isTarget ? 'target' : 'distractor', is_target_ball: event.isTarget,
    formal_zone_entry_time_ms: event.entryTimeMs,
    formal_zone_exit_time_ms: event.windowEndReason === 'left_zone' ? event.exitTimeMs : null,
    response_window_end_time_ms: event.windowEndMs, window_end_reason: event.windowEndReason,
    has_response: Boolean(first), classification_click_time_ms: first?.atMs ?? null,
    classification_button: first?.button ?? null,
    classification_result: first ? first.correct ? 'correct' : 'wrong' : 'unanswered',
    classification_response_time_s: firstResponseSeconds, removed_on_response: Boolean(first),
  }
}

export function dualAnchorGuardEventResult(event: GuardClassification['events'][number]) {
  const { first, correct, firstResponseSeconds, correctResponseSeconds } = guardClassificationTiming(event)
  return {
    ball_id: event.ballId, zone_id: event.zoneId,
    ball_type: event.isTarget ? 'target' : 'distractor', is_target_ball: event.isTarget,
    formal_zone_entry_time_ms: event.entryTimeMs,
    formal_zone_exit_time_ms: event.windowEndReason === 'left_zone' ? event.exitTimeMs : null,
    response_window_end_time_ms: event.windowEndMs, window_end_reason: event.windowEndReason,
    first_click_time_ms: first?.atMs ?? null, first_click_button: first?.button ?? null, first_click_correct: first?.correct ?? null,
    first_response_time_s: firstResponseSeconds, wrong_click_count: event.clicks.filter(click => !click.correct).length,
    response_click_time_ms: correct?.atMs ?? null, was_correctly_handled: Boolean(correct),
    response_time_s: correctResponseSeconds, response_status: correct ? 'success' : first ? 'wrong_only' : 'unanswered',
  }
}

export function dualAnchorExportData(records: readonly FormalRecord[]) {
  const selected = records.filter(record => record.stage === 'dual-anchor' && record.experimentId === DUAL_ANCHOR_EXPERIMENT_ID && record.status === '已完成')
  const unique = new Set<string>()
  const trials: ExportRow[] = [], guardEvents: ExportRow[] = [], clicks: ExportRow[] = [], uavEvents: ExportRow[] = [], anchorEvents: ExportRow[] = []
  for (const record of selected) {
    const identity = `${record.participantId.trim()}\u001f${record.experimentId}\u001f${record.conditionId}\u001f${record.trialId}`
    if (unique.has(identity)) throw new Error(`发现重复试次：${record.participantId}/${record.conditionId}/${record.trialId}`)
    unique.add(identity)
    const row = dualAnchorTrialResult(record); validate(record, row); trials.push(row)
    const eventPrefix = { participant_id: row.participant_id, experiment_id: row.experiment_id, condition_id: row.condition_id, trial_id: row.trial_id, scene_version: row.scene_version, mot_rule_version: row.mot_rule_version ?? 'legacy' }
    const eventId = (id: string) => `${record.participantId.trim()}-${record.conditionId}-${record.trialId}-${id}`
    for (const event of record.guardClassification?.events ?? []) {
      const linkedId = eventId(event.eventId)
      const single = record.guardClassification?.ruleVersion === SINGLE_RESPONSE_RULE_VERSION
      guardEvents.push({ ...eventPrefix, event_id: linkedId, ...(single ? dualAnchorSingleEventResult(event) : dualAnchorGuardEventResult(event)) })
      event.clicks.forEach((click, index) => clicks.push({
        ...eventPrefix, interaction_type: 'guard_classification', ball_id: event.ballId, click_time_ms: click.atMs,
        task_phase: click.phase ?? null,
        click_result: click.correct ? 'correct' : 'wrong', related_event_id: linkedId,
        mouse_button: click.button, ...(single ? { classification_response_time_s: (click.atMs - event.entryTimeMs) / 1000 } : { click_index: index + 1 }),
      }))
    }
    for (const event of record.dualAnchorMot?.guardRecognition.events ?? []) guardEvents.push({ ...eventPrefix, event_id: eventId(event.eventId), ball_id: event.ballId, zone_id: event.zoneId, ball_type: event.isTarget ? 'target' : 'distractor', is_target_ball: event.isTarget, formal_zone_entry_time_ms: event.entryTimeMs, formal_zone_exit_time_ms: null, response_window_end_time_ms: null, response_click_time_ms: event.isTarget && row.critical_target_response_time_s !== null ? finite(event.responseTimeMs) : null, was_correctly_handled: event.isTarget && row.critical_target_response_time_s !== null, response_time_s: event.isTarget ? row.critical_target_response_time_s : null })
    const formalClicks = record.guardClassification ? [] : record.attentionLoadData?.guardConfirmation?.opportunity?.clicks ?? []
    for (const click of formalClicks) {
      const linked = click.result === 'correct' ? record.dualAnchorMot?.guardRecognition.events.find(event => event.isTarget && event.ballId === click.objectId && event.responseTimeMs === click.atMs) : null
      clicks.push({ ...eventPrefix, interaction_type: 'guard_click', ball_id: click.objectId, click_time_ms: click.atMs, task_phase: click.phase, click_result: click.result, related_event_id: linked ? eventId(linked.eventId) : null })
    }
    for (const mark of record.dualAnchorData?.targetMarking?.markEvents ?? []) {
      clicks.push({ ...eventPrefix, interaction_type: mark.eventType === 'mark' ? 'target_mark' : 'target_unmark', ball_id: mark.ballId, click_time_ms: mark.atMs, task_phase: 'marking', click_result: mark.eventType, related_event_id: null })
      anchorEvents.push({ ...eventPrefix, anchor_type: mark.eventType === 'mark' ? 'target_mark' : 'target_unmark', ball_id: mark.ballId, zone_id: null, start_time_ms: mark.atMs, end_time_ms: null, is_target_ball: null })
    }
    for (const warning of record.dualAnchorData?.eventAnchorDetails?.warningVisits ?? []) anchorEvents.push({ ...eventPrefix, anchor_type: 'warning_visit', ball_id: warning.ballId, zone_id: warning.zoneId, start_time_ms: warning.entryTimeMs, end_time_ms: finite(warning.exitTimeMs), is_target_ball: warning.isTarget })
    for (const flash of record.dualAnchorData?.eventAnchorDetails?.visualWarnings ?? []) anchorEvents.push({ ...eventPrefix, anchor_type: 'boundary_flash', ball_id: null, zone_id: flash.zoneId, start_time_ms: flash.startTimeMs, end_time_ms: finite(flash.endTimeMs), is_target_ball: null })
    const flight = record.attentionLoadData?.uavStability
    for (const sample of flight?.positions ?? []) uavEvents.push({ ...eventPrefix, record_type: 'position', at_ms: sample.atMs, elapsed_s: sample.disturbanceSeconds, center_x: sample.uavCenterX, deviation: sample.deviation, zone: sample.currentState })
    for (const event of flight?.boundaryEvents ?? []) uavEvents.push({ ...eventPrefix, record_type: 'departure', triggered_at_ms: event.leftGreenAtMs, ended_at_ms: event.returnedGreenAtMs, correction_key: event.correctKey, correction_at_ms: event.firstCorrectKeyAtMs, correction_outcome: event.firstCorrectKeyAtMs === null ? '未记录正确修正' : '已正确修正', reaction_s: event.reactionTimeSeconds })
    for (const transition of flight?.zoneTransitions ?? []) uavEvents.push({ ...eventPrefix, record_type: 'zone_transition', at_ms: transition.atMs, previous_zone: transition.from, zone: transition.to, deviation: transition.deviation })
    for (const press of flight?.presses ?? []) uavEvents.push({ ...eventPrefix, record_type: 'correction', at_ms: press.atMs, elapsed_s: press.disturbanceSeconds, deviation: press.deviation, correction_key: press.key, correction_outcome: flight?.boundaryEvents.some(event => event.firstCorrectKeyAtMs === press.atMs) ? '首次正确修正' : '有效控制输入' })
    for (const event of flight?.driftWindows ?? []) uavEvents.push({ ...eventPrefix, record_type: 'disturbance', event_id: event.eventId ?? null, scheduled_start_s: event.startSeconds, scheduled_end_s: event.endSeconds, triggered_at_ms: finite(event.triggeredAtMs), ended_at_ms: finite(event.endedAtMs), direction: event.direction, deviation_type: event.deviationType ?? 'normal', base_drift_strength: finite(event.baseDriftStrength ?? event.strength), actual_drift_strength: finite(event.actualDriftStrength ?? event.strength), amplitude_multiplier: event.enhancementMultiplier ?? 1, speed_multiplier: event.speedMultiplier ?? 1, observed_peak_deviation: finite(event.observedPeakDeviation), observed_peak_speed: finite(event.observedPeakSpeed) })
  }
  const groups = new Map<string, ExportRow[]>()
  for (const row of trials) { const key = `${row.participant_id}\u001f${row.experiment_id}\u001f${row.condition_id}\u001f${row.mot_rule_version ?? 'legacy'}`; groups.set(key, [...groups.get(key) ?? [], row]) }
  const summary: ExportRow[] = [...groups.values()].map(rows => {
    const first = rows[0], result: ExportRow = Object.fromEntries(identityFields.map(item => [item.key, first[item.key]]))
    const count = (key: string) => sum(rows, key)
    const remaining = count('remaining_target_count'), entries = count('valid_target_entry_event_count'), correct = count('correct_target_entry_event_count'), uavSeconds = count('uav_task_duration_s')
    Object.assign(result, { valid_trial_count: rows.length, completion_status: '已完成', remaining_target_count: remaining, final_correct_identification_count: count('final_correct_identification_count'), final_incorrect_identification_count: count('final_incorrect_identification_count'), final_identification_accuracy_pct: remaining ? count('final_correct_identification_count') / remaining * 100 : null, final_identification_duration_s: mean(rows.map(row => finite(row.final_identification_duration_s as number | null))), valid_target_entry_event_count: entries, correct_target_entry_event_count: correct, warning_target_accuracy_pct: entries ? correct / entries * 100 : null, warning_correct_click_count: count('warning_correct_click_count'), warning_false_click_count: count('warning_false_click_count'), critical_target_response_time_s: rows.length === 1 ? first.critical_target_response_time_s : null, uav_safe_corridor_rate_pct: weighted(rows, 'uav_safe_corridor_rate_pct', 'uav_task_duration_s'), uav_mean_lateral_deviation: weighted(rows, 'uav_mean_lateral_deviation', 'uav_task_duration_s'), uav_deviation_time_ratio_pct: uavSeconds ? count('uav_deviation_duration_s') / uavSeconds * 100 : null, uav_mean_correction_reaction_time_s: null, uav_safe_zone_exit_count: count('uav_safe_zone_exit_count'), uav_ad_keypress_count: count('uav_ad_keypress_count'), uav_task_duration_s: uavSeconds, uav_deviation_duration_s: count('uav_deviation_duration_s'), uav_danger_duration_s: count('uav_danger_duration_s'), uav_danger_rate_pct: weighted(rows, 'uav_danger_rate_pct', 'uav_task_duration_s'), target_mark_count: rows.some(row => row.target_mark_count !== null) ? count('target_mark_count') : null, target_mark_correct_count: rows.some(row => row.target_mark_correct_count !== null) ? count('target_mark_correct_count') : null, target_mark_incorrect_count: rows.some(row => row.target_mark_incorrect_count !== null) ? count('target_mark_incorrect_count') : null, target_mark_accuracy_pct: null })
    const related = selected.filter(record => record.participantId.trim() === first.participant_id && record.conditionId === first.condition_id)
    if (first.mot_rule_version) {
      for (const key of legacyMotMetricKeys) delete result[key]
      const events = related.filter(record => record.guardClassification?.ruleVersion === first.mot_rule_version).flatMap(record => record.guardClassification?.events ?? [])
      Object.assign(result, classificationMetricsForVersion(first.mot_rule_version, events), { mot_rule_version: first.mot_rule_version })
    }
    const sameRule = related.filter(record => (record.guardClassification?.ruleVersion ?? null) === (first.mot_rule_version ?? null))
    const rts = sameRule.flatMap(record => record.attentionLoadData?.uavStability?.boundaryEvents.map(event => event.reactionTimeSeconds).filter((value): value is number => value !== null) ?? [])
    result.uav_mean_correction_reaction_time_s = mean(rts)
    if (result.target_mark_count !== null) result.target_mark_accuracy_pct = (result.target_mark_count as number) ? (result.target_mark_correct_count as number) / (result.target_mark_count as number) * 100 : null
    return result
  })
  const classificationOnly = trials.length > 0 && trials.every(row => Boolean(row.mot_rule_version))
  const fieldsForExport = (fields: readonly Field[]) => fields.filter(item => includeDualAnchorExportField(item.key, trials))
  const fieldDefinitions: ExportRow[] = [...dualAnchorSheets.flatMap(sheet => fieldsForExport(sheet.fields).map(item => ({ sheet_name: sheet.name, field_name: item.key, chinese_name: item.label, data_type: item.type, unit: item.unit, definition: sheet.name === '实验汇总结果' ? summaryDefinitions[item.key] ?? item.definition : item.definition, data_source: item.source, missing_rule: item.missing }))), ...dictionaryFields.map(item => ({ sheet_name: '字段说明', field_name: item.key, chinese_name: item.label, data_type: item.type, unit: item.unit, definition: item.definition, data_source: item.source, missing_rule: item.missing }))]
  return { summary, trials, guardEvents, clicks, uavEvents, anchorEvents, fieldDefinitions, classificationOnly }
}
