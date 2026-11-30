<script setup lang="ts">
import DesignAlert from '~/components/design/Alert.vue'

withDefaults(defineProps<{ unverified?: boolean }>(), { unverified: false })
</script>

<template>
  <div v-if="unverified" class="mb-5">
    <DesignAlert kind="warning">
      Your account is being verified. You can set up now. Clients can't see you until you're verified.
    </DesignAlert>
  </div>
</template>
