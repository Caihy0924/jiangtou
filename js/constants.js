/* 纯常量：不依赖 DOM，可被 Node 直接 import 做单测 */
export const LIMITS = {
  maxBlocks: 8,       // 大纲块数 + 加深块数 的硬上限
  maxDeepens: 2,      // 允许模型插入更细拓展块的次数
  maxCalls: 14,       // 本次会话的 API 调用次数上限
  maxGeneratedExperiments: 3, // 一次会话最多尝试生成几次互动实验
  tokenBudget: 300000 // 本次会话的输入+输出 token 预算（模型自己看不到这个数，客户端统计）
};
