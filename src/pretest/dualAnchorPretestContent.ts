export const dualAnchorPretestContent = {
  title: '预实验',
  study: '多任务并行情境下双锚点认知支持策略对任务绩效的影响研究',
  subtitle: '通过预实验检验实验任务的可理解性、操作流程的合理性、认知支持策略的可操作性以及实验系统运行的稳定性，为后续正式实验提供依据。',
  purposes: [
    { title: '任务可理解性', description: '检查被试能否理解 MOT 主任务和 UAV 次任务的要求与操作规则。' },
    { title: '任务操作熟悉度', description: '检查被试能否独立完成主任务、次任务及双任务并行操作。' },
    { title: '认知支持策略可操作性', description: '检查目标锚点、事件锚点及双锚点联合支持能否被正确理解和使用。' },
    { title: '实验流程合理性', description: '检查各熟悉阶段与正式预实验测试之间的衔接。' },
    { title: '实验系统稳定性', description: '检查任务运行、交互响应、实验计时与数据记录。' },
  ],
  participants: [
    { label: '预实验被试数量', value: null },
    { label: '被试基本情况', value: null },
    { label: '被试招募方式', value: null },
    { label: '被试参与条件', value: null },
    { label: '相关任务经验', value: null },
  ],
  environment: [
    { label: '实验计算机及显示设备', value: null },
    { label: '实验输入设备', value: null },
    { label: '实验运行软件及版本', value: null },
    { label: '实验场地', value: null },
    { label: '实验环境条件', value: null },
  ],
  stages: [
    {
      number: 'X.3.1', title: '主任务熟悉',
      description: '熟悉 MOT 小球运动、重点目标追踪及警戒区规则，独立完成主任务练习。',
      actions: ['观察目标运动与交叉', '练习目标识别与警戒区点击'],
    },
    {
      number: 'X.3.2', title: '次任务熟悉',
      description: '熟悉 UAV 航线偏移、安全航道与风险区域，练习使用 A / D 键修正。',
      actions: ['辨认航道颜色与偏移状态', '练习 A / D 左右修正'],
    },
    {
      number: 'X.3.3', title: '双任务熟悉',
      description: '同时执行 MOT 与 UAV，适应并行操作中的注意分配和任务切换。',
      actions: ['持续追踪 MOT 目标', '在 UAV 偏航时完成修正'],
    },
    {
      number: 'X.3.4', title: '策略提示学习',
      description: '了解各认知支持策略的含义和使用方式，为完整测试做好准备。',
      actions: ['无支持：不提供额外认知支持', '目标锚点：主动标记目标并保持视觉强化', '事件锚点：警戒区边界闪烁提示关键事件', '双锚点联合支持：结合目标与事件锚点'],
    },
    {
      number: 'X.3.5', title: '正式预实验测试',
      description: '按预实验安排开展完整测试，记录流程、任务参数、界面与数据方面的问题。',
      actions: ['检查双任务与支持策略呈现', '检查 UAV 负荷及任务时长', '检查完成流程、数据统计与导出'],
    },
  ],
} as const
