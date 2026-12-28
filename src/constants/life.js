/**
 * V2 生活库常量：美食 / 运动 / 作息
 */

export const RECIPE_CATEGORIES = ['家常菜', '快手菜', '汤羹', '早餐', '低脂餐', '烘焙', '其他'];

export const EXERCISE_CATEGORIES = ['有氧', '力量', '拉伸瑜伽', '球类', '户外', '其他'];

export const DIFFICULTY_LEVELS = ['简单', '中等', '较难'];

export const RECIPE_EMOJI = '🍳';
export const EXERCISE_EMOJI = '🏃';

// 作息时间块类型
export const ROUTINE_TYPES = [
	{ key: 'sleep', label: '睡眠', emoji: '😴', color: '#6366F1', bg: 'rgba(99,102,241,.12)' },
	{ key: 'morning', label: '晨起', emoji: '🌅', color: '#F59E0B', bg: 'rgba(245,158,11,.14)' },
	{ key: 'meal', label: '用餐', emoji: '🍚', color: '#22C55E', bg: 'rgba(34,197,94,.12)' },
	{ key: 'work', label: '工作学习', emoji: '💼', color: '#4F6EF7', bg: 'rgba(79,110,247,.12)' },
	{ key: 'exercise', label: '运动', emoji: '🏃', color: '#F43F5E', bg: 'rgba(244,63,94,.10)' },
	{ key: 'rest', label: '休息放松', emoji: '☕', color: '#14B8A6', bg: 'rgba(20,184,166,.12)' },
	{ key: 'other', label: '其他', emoji: '📌', color: '#9CA3AF', bg: 'rgba(156,163,175,.14)' },
];

export function routineTypeMeta(key) {
	return ROUTINE_TYPES.find((t) => t.key === key) || ROUTINE_TYPES[ROUTINE_TYPES.length - 1];
}

// 根据近 7 天完成率给一句本地建议（非 AI）
export function routineAdvice(rate) {
	if (rate >= 0.85) return '作息执行非常稳定，继续保持当前节奏，注意留足放松时间。';
	if (rate >= 0.6) return '整体节奏不错，优先固定起床和睡觉时间，更容易形成习惯。';
	if (rate >= 0.3) return '完成率一般，建议先只保留 3 个最关键的时间块（起床、运动、睡觉）。';
	return '刚开始不要排太满，先从固定睡眠和晨起两件事做起，稳定后再逐步增加。';
}
