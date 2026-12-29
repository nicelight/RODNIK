/// <reference types="vite/client" />
import { createApp } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import i18next from 'i18next'
import StageShell from './StageShell.vue'
import TelegramSignIn from './access/TelegramSignIn.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: TelegramSignIn },
    { path: '/admin', component: () => import('./admin/AdminSignIn.vue') },
  ],
})

void i18next.init({
  lng: 'ru',
  fallbackLng: false,
  resources: {
    ru: { translation: {
      adminSignIn: 'Вход для администратора',
      login: 'Логин',
      password: 'Пароль',
      enter: 'Войти',
      statistics: 'Статистика',
      online: 'Онлайн',
      registered: 'Зарегистрировано',
      accountId: 'ID RODNIK',
      lastHeartbeat: 'Последний маячок',
      noAccounts: 'Пользователей нет',
      listUnavailable: 'Не удалось открыть список. Нажмите на число ещё раз.',
      pageNumber: 'Страница {{page}}',
      previousPage: 'Назад',
      nextPage: 'Далее',
      invalidCredentials: 'Проверьте логин и пароль.',
      signIn: 'Войти через Telegram',
      signOut: 'Выйти',
      register: 'Создать аккаунт',
      cancel: 'Отмена',
      warning: 'Убедитесь, что вы входите в приложение со своего основного аккаунта Telegram. После регистрации сменить привязанный аккаунт Telegram будет нельзя.',
      yourName: 'Как вас зовут?',
      centerTree: 'К центру',
      selectGroup: 'Выбрать',
      finishGroup: 'Готово',
      inGroup: 'В группе для перемещения',
      zoomIn: 'Приблизить',
      zoomOut: 'Отдалить',
      openBranch: 'Раскрыть ветвь',
      goToPerson: 'Перейти — {{name}}',
      closeFamily: 'Ближайшие родные',
      familyTree: 'Семейное дерево',
      parent: 'Родитель',
      child: 'Ребёнок',
      spouse: 'Супруг или супруга',
      relative: 'Родственник',
      newRelation: 'Кого добавить?',
      separate: 'Без связи',
      relativeName: 'Имя',
      optionalName: 'Можно оставить пустым',
      variants: 'Варианты имени',
      onePerLine: 'Каждый вариант с новой строки',
      addPerson: 'Добавить человека',
      addChild: 'Добавить ребёнка',
      parentName: 'Имя мамы или папы',
      addParent: 'Добавить родителя',
      ownCard: 'Ваша карточка',
      startTree: 'Начать дерево',
      invalidName: 'Проверьте имя.',
      treeDenied: 'Нет доступа к дереву.',
      treeUnavailable: 'Не удалось открыть дерево. Попробуйте ещё раз.',
      retry: 'Попробовать ещё раз',
      unavailable: 'Сейчас войти не удалось. Попробуйте ещё раз.',
      logoutFailed: 'Не удалось выйти. Повторите попытку.',
      waiting: 'Подождите…',
      cancelled: 'Вход отменён.',
    } },
  },
}).then(() => createApp(StageShell).use(router).mount('#app'))
