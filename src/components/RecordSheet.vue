<script setup lang="ts">
import { useId } from 'vue';
import { useStore } from '../composables/useStore';
import BaseSheet from './BaseSheet.vue';

/** Add / edit sheet for one record: the form fields go in the default slot; the footer has delete (edit only) and save */
defineProps<{ open: boolean; title: string; isEditing: boolean; busy: boolean; keyboard?: boolean }>();
const emit = defineEmits<{ close: []; submit: []; delete: [] }>();

const { state } = useStore();
const formId = useId();
</script>

<template>
  <BaseSheet :open="open" :title="title" :keyboard="keyboard" @close="emit('close')">
    <form :id="formId" novalidate class="space-y-3.5" @submit.prevent="emit('submit')">
      <slot />
    </form>

    <template #footer>
      <button
        v-if="isEditing"
        type="button"
        :disabled="!state.ready || busy"
        class="btn btn-danger h-12 basis-2/5 text-base"
        @click="emit('delete')"
      >
        刪除
      </button>
      <button type="submit" :form="formId" :disabled="!state.ready || busy" class="btn btn-primary h-12 flex-1 text-base">
        {{ isEditing ? '更新' : '儲存' }}
      </button>
    </template>
  </BaseSheet>
</template>
