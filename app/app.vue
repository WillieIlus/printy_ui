<template>
  <NuxtRouteAnnouncer />
  <NuxtLoadingIndicator :color="loadingColour" :height="3" :throttle="0" />
  <p v-if="auth.logoutFailed" role="alert" class="p-4 text-center">Could not sign out. <button class="underline" @click="auth.logout()">Retry</button></p>
  <p v-if="route.query.wrongDesk && auth.isAuthenticated" role="status" class="p-4 text-center">Your account cannot open that desk. <NuxtLink class="underline" :to="auth.homeRoute">Go to your desk</NuxtLink></p>
  <p v-if="auth.pending" role="status" class="p-4 text-center">Checking your session…</p>
  <p v-else-if="auth.expired && route.path.startsWith('/app/') && route.path !== '/app/client-invite'" role="alert" class="p-4 text-center">
    Your session expired. <NuxtLink class="underline" :to="{ path: '/sign-in', query: { redirect: route.fullPath } }">Sign in again to continue.</NuxtLink>
  </p>
  <NuxtLayout v-else>
    <NuxtPage />
  </NuxtLayout>
</template>

<script setup lang="ts">
import { BRAND_COLOURS } from '~/shared/brand'

const auth = useAuthStore()
const route = useRoute()
const loadingColour = BRAND_COLOURS.orange
</script>
