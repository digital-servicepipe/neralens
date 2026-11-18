import type { AgentGroup } from '../types/domain';

export const palette = {
  bg: '#030303',
  surface: '#0f0f0f',
  card: '#0f0f0f',
  cardHover: '#1f1f1f',
  border: '#222222',
  borderStrong: '#333333',
  text: '#f5f5f5',
  muted: '#8e8e8e',
  accent: '#7cff5a',
  accentSoft: '#b0ff9c',
  danger: '#f55e57',
  warning: '#eeb720',
  info: '#4290f0',
};

export const chartColors = ['#4290f0', '#eeb720', '#e8649d', '#8d58ee', '#50c3b6', '#94a3b8', '#c4c7c5'];

export const agentGroupChartColors: Record<AgentGroup, string> = {
  ai_data_scraper_bot: '#f7632f',
  ai_assistant_bot: '#01cdcb',
  ai_agent_bot: '#CCCCCC',
  ai_bot_search_crawler: '#a78bfa',
};
