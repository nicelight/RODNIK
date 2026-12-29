/// <reference types="vite/client" />
import { createApp } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import i18next from 'i18next'
import StageShell from './StageShell.vue'
import TelegramSignIn from './access/TelegramSignIn.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [{ path: '/', component: TelegramSignIn }],
})

void i18next.init({
  lng: 'ru',
  fallbackLng: false,
  resources: {
    ru: { translation: {
      signIn: 'Войти через Telegram',
      signOut: 'Выйти',
      register: 'Создать аккаунт',
      cancel: 'Отмена',
      warning: 'Убедитесь, что вы входите в приложение со своего основного аккаунта Telegram. После регистрации сменить привязанный аккаунт Telegram будет нельзя.',
      signedIn: 'Вы вошли в Родник',
      retry: 'Попробовать ещё раз',
      unavailable: 'Сейчас войти не удалось. Попробуйте ещё раз.',
      logoutFailed: 'Не удалось выйти. Повторите попытку.',
      waiting: 'Подождите…',
      cancelled: 'Вход отменён.',
    } },
  },
}).then(() => createApp(StageShell).use(router).mount('#app'))
