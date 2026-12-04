<script setup lang="ts">
import { computed, ref } from 'vue'
import DesignButton from '~/components/design/Button.vue'
import { HANDOVER_CODE_MAX_LENGTH, handoverCodeProblem, normalizeHandoverCode, suggestHandoverCode } from '~/shared/handover'

/**
 * QA BUG-006: the handover-code field the backend contract needs.
 *
 * mode="dispatch": the printer/manager records the code that goes with the
 * parcel, then marks the job dispatched (in_production|finishing|ready →
 * delivered). mode="receive": the buyer types the code from the parcel
 * ("I received it") to move delivered → completed. The parent performs the
 * request; this form only validates the shape and emits the normalised code.
 */
const props = withDefaults(defineProps<{
  mode: 'dispatch' | 'receive'
  busy?: boolean
  error?: string
  submitLabel?: string
  tone?: 'light' | 'dark'
}>(), {
  busy: false,
  error: '',
  submitLabel: '',
  tone: 'light',
})

const emit = defineEmits<{ submit: [code: string] }>()

const code = ref('')
const touched = ref(false)
const problem = computed(() => handoverCodeProblem(code.value))
const shown = computed(() => (touched.value ? problem.value : '') || props.error)
const label = computed(() => props.submitLabel || (props.mode === 'dispatch' ? 'Mark dispatched' : 'I received it'))
const inputId = `handover-${Math.random().toString(36).slice(2, 8)}`

function onInput(event: Event) {
  code.value = (event.target as HTMLInputElement).value.toUpperCase()
}

function generate() {
  code.value = suggestHandoverCode()
  touched.value = false
}

function submit() {
  touched.value = true
  if (problem.value || props.busy) return
  emit('submit', normalizeHandoverCode(code.value))
}
</script>

<template>
  <form class="flex flex-col gap-2" :data-testid="`handover-${mode}`" novalidate @submit.prevent="submit">
    <label :for="inputId" class="text-[11px] font-bold uppercase tracking-[0.18em]" :class="tone === 'dark' ? 'text-paper/70' : 'text-ink-2'">
      Handover code
    </label>
    <p class="text-xs" :class="tone === 'dark' ? 'text-paper/70' : 'text-ink-2'">
      <template v-if="mode === 'dispatch'">Write this code on the parcel or give it to the rider. The client types it when the parcel arrives. That completes the job.</template>
      <template v-else>Type the code that came with your parcel. This confirms you received it and completes the job.</template>
    </p>
    <div class="flex flex-col gap-2 sm:flex-row">
      <input
        :id="inputId"
        :value="code"
        type="text"
        inputmode="text"
        autocomplete="off"
        autocapitalize="characters"
        spellcheck="false"
        :maxlength="HANDOVER_CODE_MAX_LENGTH + 4"
        placeholder="K7-4Q"
        data-testid="handover-input"
        class="h-11 w-full rounded-xl border px-3 text-base font-bold uppercase tracking-[0.2em] text-ink outline-none sm:max-w-[14rem]"
        :class="shown ? 'border-red bg-red-soft' : 'border-line bg-card focus:border-role'"
        :aria-invalid="Boolean(shown)"
        :aria-describedby="shown ? `${inputId}-error` : undefined"
        @input="onInput"
        @blur="touched = Boolean(code)"
      >
      <DesignButton type="submit" tone="primary" :disabled="busy" data-testid="handover-submit">{{ busy ? 'Sending…' : label }}</DesignButton>
      <DesignButton v-if="mode === 'dispatch'" type="button" tone="ghost" size="sm" :disabled="busy" @click="generate">Make a code</DesignButton>
    </div>
    <p v-if="shown" :id="`${inputId}-error`" role="alert" class="text-sm font-semibold" :class="tone === 'dark' ? 'text-red-soft' : 'text-red'" data-testid="handover-error">{{ shown }}</p>
  </form>
</template>
