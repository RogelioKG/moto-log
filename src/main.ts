import { createApp } from 'vue';
import { registerSW } from 'virtual:pwa-register';
import App from './App.vue';
import './style.css';
import { useToast } from './composables/useToast';
import { initStore } from './composables/useStore';

void initStore();
createApp(App).mount('#app');

// registerType 'prompt': a new version does not reload by itself (that could wipe a form being filled in); the user decides when
const updateSW = registerSW({
  immediate: true,
  onOfflineReady() {
    useToast().show('已可離線使用', 'info');
  },
  onNeedRefresh() {
    useToast().show('有新版本可用', 'info', {
      durationMs: null,
      action: { label: '重新整理', run: () => updateSW(true) },
    });
  },
});
