<script setup lang="ts">
import DesignAlert from '~/components/design/Alert.vue'

withDefaults(defineProps<{ unverified?: boolean }>(), { unverified: false })
</script>

<template>
  <div v-if="unverified" class="mb-5" data-testid="pending-verification-banner">
    <DesignAlert kind="warning">
      <p class="font-bold">Pending verification</p>
      <p class="mt-0.5">Your account is pending verification. You can complete your profile and pricing, but you can't prepare or send quotes, send quotes to clients, or dispatch jobs until Printy verifies you.</p>
    </DesignAlert>
  </div>
</template>
