import { ref } from 'vue';

export type TabName = 'ride' | 'fuel' | 'charts';

/** The visible tab (UI navigation state, kept apart from the data store) */
const activeTab = ref<TabName>('ride');

export function useTab() {
  return activeTab;
}
